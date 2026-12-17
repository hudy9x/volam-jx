#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

ZIP_DIR="$REPO_ROOT/apps/client/zip"
DEST_DIR="$REPO_ROOT/apps/client"
ARCHIVE_NAME="public.zip"
TMP_DIR=""
VERIFY=1
CLEAN=0

usage() {
  cat <<EOF
Cách dùng: $(basename "$0") [tùy chọn]

Giải nén Split ZIP chuẩn (public.z01, public.z02, ..., public.zip) từ apps/client/zip vào apps/client/public.

Tùy chọn:
  --zip-dir <dir>   Thư mục chứa các file public.z* và public.zip (mặc định: $ZIP_DIR)
  --dest <dir>      Thư mục cha nơi giải nén thư mục public/ (mặc định: $DEST_DIR)
  --tmp-dir <dir>   Thư mục tạm khi fallback sang môi trường không có bsdtar/7z (mặc định: TMPDIR hệ thống)
  --no-verify       Bỏ qua bước kiểm tra checksum SHA256SUMS
  --clean           Xóa thư mục <dest>/public cũ trước khi giải nén
  -h, --help        Hiển thị hướng dẫn này
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --zip-dir)
      ZIP_DIR="$2"
      shift 2
      ;;
    --dest)
      DEST_DIR="$2"
      shift 2
      ;;
    --tmp-dir)
      TMP_DIR="$2"
      shift 2
      ;;
    --no-verify)
      VERIFY=0
      shift
      ;;
    --clean)
      CLEAN=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Lỗi: tham số không hợp lệ '$1'" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ ! -d "$ZIP_DIR" ]]; then
  echo "Lỗi: không tìm thấy thư mục chứa file zip '$ZIP_DIR'." >&2
  exit 1
fi

ZIP_DIR="$(cd "$ZIP_DIR" && pwd)"
BASE_NAME="${ARCHIVE_NAME%.zip}"
MAIN_ZIP="$ZIP_DIR/$ARCHIVE_NAME"

if [[ ! -f "$MAIN_ZIP" ]]; then
  echo "Lỗi: không tìm thấy file chính '$MAIN_ZIP'." >&2
  exit 1
fi

# Sắp xếp các mảnh .z01, .z02, ..., .z99, .z100 theo đúng thứ tự số học
SPLIT_PARTS=()
while IFS= read -r part; do
  [[ -n "$part" ]] && SPLIT_PARTS+=("$part")
done < <(find "$ZIP_DIR" -maxdepth 1 -type f -name "${BASE_NAME}.z[0-9]*" | awk -F'.z' '{print $NF "\t" $0}' | sort -n | cut -f2-)

TOTAL_FILES=$((${#SPLIT_PARTS[@]} + 1))
echo "Tìm thấy ${TOTAL_FILES} file (${#SPLIT_PARTS[@]} mảnh .z* + $ARCHIVE_NAME) trong '$ZIP_DIR'."

if [[ "$VERIFY" -eq 1 && -f "$ZIP_DIR/SHA256SUMS" ]]; then
  echo "Đang kiểm tra toàn vẹn SHA256SUMS..."
  if command -v shasum >/dev/null 2>&1; then
    (cd "$ZIP_DIR" && shasum -a 256 -c SHA256SUMS)
  elif command -v sha256sum >/dev/null 2>&1; then
    (cd "$ZIP_DIR" && sha256sum -c SHA256SUMS)
  else
    echo "Cảnh báo: không có shasum/sha256sum, bỏ qua bước kiểm tra checksum." >&2
  fi
fi

mkdir -p "$DEST_DIR"
DEST_DIR="$(cd "$DEST_DIR" && pwd)"

if [[ "$CLEAN" -eq 1 && -d "$DEST_DIR/public" ]]; then
  echo "Đang xóa thư mục cũ '$DEST_DIR/public'..."
  rm -rf "$DEST_DIR/public"
fi

TAR_BIN=""
if command -v bsdtar >/dev/null 2>&1; then
  TAR_BIN="bsdtar"
elif command -v tar >/dev/null 2>&1 && tar --version 2>&1 | grep -qi "bsdtar"; then
  TAR_BIN="tar"
fi

echo "Đang giải nén vào '$DEST_DIR'..."
if [[ ${#SPLIT_PARTS[@]} -eq 0 ]]; then
  if [[ -n "$TAR_BIN" ]]; then
    "$TAR_BIN" -xf "$MAIN_ZIP" -C "$DEST_DIR"
  elif command -v unzip >/dev/null 2>&1; then
    unzip -qo "$MAIN_ZIP" -d "$DEST_DIR"
  else
    echo "Lỗi: cần có bsdtar hoặc unzip để giải nén." >&2
    exit 1
  fi
elif [[ -n "$TAR_BIN" ]]; then
  # Split ZIP chuẩn bắt đầu bằng 4-byte spanning signature PK\x07\x08 (504b0708).
  # Bỏ 4 byte này khi stream nối tiếp sẽ khôi phục luồng ZIP hợp lệ cho bsdtar mà không tốn dung lượng tạm.
  MAGIC="$(od -An -tx1 -N4 "${SPLIT_PARTS[0]}" | tr -d ' \n')"
  if [[ "$MAGIC" == "504b0708" ]]; then
    (tail -c +5 "${SPLIT_PARTS[0]}"; cat "${SPLIT_PARTS[@]:1}" "$MAIN_ZIP") | "$TAR_BIN" -xf - -C "$DEST_DIR"
  else
    cat "${SPLIT_PARTS[@]}" "$MAIN_ZIP" | "$TAR_BIN" -xf - -C "$DEST_DIR"
  fi
elif command -v 7z >/dev/null 2>&1; then
  7z x -y -o"$DEST_DIR" "$MAIN_ZIP" >/dev/null
else
  if ! command -v zip >/dev/null 2>&1 || ! command -v unzip >/dev/null 2>&1; then
    echo "Lỗi: cần có bsdtar, 7z hoặc bộ zip/unzip để giải nén Split ZIP." >&2
    exit 1
  fi
  BASE_TMP="${TMP_DIR:-${TMPDIR:-/tmp}}"
  mkdir -p "$BASE_TMP"
  TMP_WORK="$(mktemp -d "${BASE_TMP%/}/public-merge.XXXXXX")"
  trap 'rm -rf "$TMP_WORK"' EXIT
  zip -q -FF "$MAIN_ZIP" --out "$TMP_WORK/$ARCHIVE_NAME" </dev/null
  unzip -qo "$TMP_WORK/$ARCHIVE_NAME" -d "$DEST_DIR"
fi

echo "Hoàn tất! Đã giải nén tại '$DEST_DIR/public'."
