#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

SRC_DIR="$REPO_ROOT/apps/client/public"
OUT_DIR="$REPO_ROOT/apps/client/zip"
ARCHIVE_NAME="public.zip"
CHUNK_SIZE="200m"
ZIP_LEVEL="1"

usage() {
  cat <<EOF
Cách dùng: $(basename "$0") [tùy chọn]

Nén thư mục apps/client/public thành Split ZIP chuẩn (.z01, .z02, ..., public.zip),
kích thước mỗi mảnh mặc định 200MB, lưu tại apps/client/zip.

Tùy chọn:
  --src <dir>     Thư mục nguồn cần nén (mặc định: $SRC_DIR)
  --out <dir>     Thư mục lưu các mảnh zip (mặc định: $OUT_DIR)
  --size <size>   Kích thước tối đa mỗi mảnh, vd 200m, 100m (mặc định: $CHUNK_SIZE)
  --level <0-9>   Mức nén zip từ 0 (nhanh nhất, không nén) đến 9 (mặc định: $ZIP_LEVEL)
  -h, --help      Hiển thị hướng dẫn này
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --src)
      SRC_DIR="$2"
      shift 2
      ;;
    --out)
      OUT_DIR="$2"
      shift 2
      ;;
    --size)
      CHUNK_SIZE="$2"
      shift 2
      ;;
    --level)
      ZIP_LEVEL="$2"
      shift 2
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

if ! command -v zip >/dev/null 2>&1; then
  echo "Lỗi: thiếu lệnh bắt buộc 'zip'." >&2
  exit 1
fi

if [[ ! -d "$SRC_DIR" ]]; then
  echo "Lỗi: không tìm thấy thư mục nguồn '$SRC_DIR'." >&2
  exit 1
fi

if ! [[ "$ZIP_LEVEL" =~ ^[0-9]$ ]]; then
  echo "Lỗi: --level phải là số từ 0 đến 9 (nhận được '$ZIP_LEVEL')." >&2
  exit 1
fi

# Info-ZIP -s yêu cầu hậu tố viết thường (vd: 200m, 1g)
CHUNK_SIZE="$(printf '%s' "$CHUNK_SIZE" | tr '[:upper:]' '[:lower:]')"
BASE_NAME="${ARCHIVE_NAME%.zip}"

SRC_DIR="$(cd "$SRC_DIR" && pwd)"
mkdir -p "$OUT_DIR"
OUT_DIR="$(cd "$OUT_DIR" && pwd)"

# Dọn sạch mọi mảnh zip cũ (cả định dạng .z01/.zip lẫn .zip.000) để tránh trộn lẫn
rm -f \
  "$OUT_DIR/${BASE_NAME}.z"[0-9]* \
  "$OUT_DIR/${ARCHIVE_NAME}" \
  "$OUT_DIR/${ARCHIVE_NAME}."* \
  "$OUT_DIR/SHA256SUMS"

SRC_PARENT="$(dirname "$SRC_DIR")"
SRC_BASE="$(basename "$SRC_DIR")"

echo "Đang nén '$SRC_DIR' -> '$OUT_DIR/$ARCHIVE_NAME' (split $CHUNK_SIZE, mức nén -$ZIP_LEVEL)..."
(cd "$SRC_PARENT" && zip -r -"$ZIP_LEVEL" -q -s "$CHUNK_SIZE" "$OUT_DIR/$ARCHIVE_NAME" "$SRC_BASE" -x '*.DS_Store' '*/.DS_Store')

if [[ ! -f "$OUT_DIR/$ARCHIVE_NAME" ]]; then
  echo "Lỗi: không tìm thấy file đầu ra '$OUT_DIR/$ARCHIVE_NAME'." >&2
  exit 1
fi

shopt -s nullglob
SPLIT_PARTS=("$OUT_DIR/${BASE_NAME}.z"[0-9]*)
shopt -u nullglob

ALL_FILES=("${SPLIT_PARTS[@]}" "$OUT_DIR/$ARCHIVE_NAME")
REL_NAMES=()
for f in "${ALL_FILES[@]}"; do
  REL_NAMES+=("$(basename "$f")")
done

# Tạo file SHA256SUMS cho toàn bộ các mảnh (.z01, ..., public.zip)
if command -v shasum >/dev/null 2>&1; then
  (cd "$OUT_DIR" && LC_ALL=C shasum -a 256 "${REL_NAMES[@]}" > SHA256SUMS)
elif command -v sha256sum >/dev/null 2>&1; then
  (cd "$OUT_DIR" && LC_ALL=C sha256sum "${REL_NAMES[@]}" > SHA256SUMS)
else
  echo "Cảnh báo: không có shasum/sha256sum, bỏ qua bước tạo SHA256SUMS." >&2
fi

echo ""
echo "Hoàn tất! Đã tạo ${#ALL_FILES[@]} file tại '$OUT_DIR':"
ls -lh "${ALL_FILES[@]}"
if [[ -f "$OUT_DIR/SHA256SUMS" ]]; then
  echo "Đã tạo file kiểm tra toàn vẹn: $OUT_DIR/SHA256SUMS"
fi
echo ""
echo "Để giải nén lại, chạy:"
echo "  bash scripts/unzip-public.sh"
