// Hand-maintained school/role metadata: learning table, SkillDesc and loose huashan.lua.
// No icon/weapon inference. Suggested sets are CHỌN; the shared planner owns point priority.
export const HUASHAN_ROUTES = [
  {
    id: 'sword', name: 'Kiếm Tông', damageKind: 'external' as const,
    skills: [1347, 1349, 1350, 1351, 1354, 1355, 1360, 1364, 1369],
    suggested: [1349, 1350, 1347, 1351, 1354, 1355, 1360],
  },
  {
    id: 'qi', name: 'Khí Tông', damageKind: 'internal' as const,
    skills: [1372, 1374, 1375, 1376, 1378, 1379, 1380, 1382, 1384],
    suggested: [1374, 1372, 1375, 1376, 1378, 1379, 1380],
  },
];

// Generic Hoa Sơn passives / trấn phái, with no branch restriction in the loaded data.
export const HUASHAN_COMMON_SKILLS = [1358, 1365, 1370];

const NOTES: Record<number, { role?: string; desc?: string; note?: string }> = {
  1349: { note: 'Làm giảm mạnh hồi nội lực. Không thuộc phương án Gợi ý Khí Tông.' },
  1351: { note: 'Tự gọi Hữu Phượng Lai Nghi khi bắt đầu thi triển, theo cấp chiêu gọi.' },
  1364: { role: 'Bùa lợi kích hoạt kiếm pháp', desc: 'Bùa lợi tự gọi Kiếm pháp · Thái Nhạc Tam Thanh Phong khi bắt đầu và có xác suất đáp trả bằng Thái Nhạc Tam Thanh Phong (1363) khi bị đánh.', note: 'Lên cấp bằng thục luyện.' },
  1365: { desc: 'Bị động cứu nguy: khi sinh lực thấp có xác suất kích hoạt Lạc Nhạn Kinh Hồng để hồi sinh lực.' },
  1369: { role: 'Bùa lợi kích hoạt kiếm pháp', desc: 'Bùa lợi tự gọi Kiếm pháp · Độc Cô Cửu Kiếm khi bắt đầu và có xác suất tự xuất Độc Cô Cửu Kiếm (1368) khi đánh trúng lúc đang bật bùa.', note: 'Lên cấp bằng thục luyện.' },
  1370: { note: 'Dữ liệu khai báo đỡ đòn; cơ chế này chưa được hỗ trợ trong chiến đấu. Gợi ý chưa cộng chiêu này.' },
  1375: { note: 'Chuyển sát thương thành nội lực chưa được hỗ trợ trong chiến đấu; Gợi ý vẫn giữ chiêu này trong tuyến hiện tại.' },
  1376: { note: 'Tự gọi Long Toàn Kiếm Khí · Công khi bắt đầu thi triển, theo cấp chiêu gọi.' },
  1378: { note: 'Phản sát thương vào nội lực chưa được hỗ trợ trong chiến đấu; Gợi ý vẫn giữ chiêu này trong tuyến hiện tại.' },
  1379: { note: 'Chuyển nội lực thành tăng uy lực kỹ năng chưa được hỗ trợ trong chiến đấu; Gợi ý vẫn giữ chiêu này trong tuyến hiện tại.' },
  1380: { note: 'Tự gọi Vô Cực Kiếm Khí khi bắt đầu. Cơ chế khí trường và kích nổ chưa được hỗ trợ đầy đủ.' },
  1384: { desc: 'Chiêu Khí Tông khai báo kích nổ khí trường quanh mình.', note: 'Kích nổ chưa được hỗ trợ trong chiến đấu; lên cấp bằng thục luyện.' },
};

export function huashanSkillInfo(id: number): { route: string; role?: string; desc?: string; note?: string } | undefined {
  const school = HUASHAN_ROUTES.find(r => r.skills.includes(id));
  const route = school?.name ?? (HUASHAN_COMMON_SKILLS.includes(id) ? 'Dùng chung' : undefined);
  return route ? { route, ...NOTES[id] } : undefined;
}
