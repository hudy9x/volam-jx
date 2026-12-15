// File cài đặt Boss Hoàng Kim trong game (được đọc/ghi trực tiếp bởi công cụ web tools/boss).
// Bạn có thể chỉnh sửa qua giao diện `npm run boss` và bấm Lưu cài đặt.
import type { GoldenBossConfig } from './types.js';

export const GOLDEN_BOSS_CONFIG: GoldenBossConfig = {
  "settings": {
    "spawnMode": "fixedTimes",
    "continuousRespawnSec": 30,
    "fixedTimes": [
      "08:30",
      "12:00",
      "19:30",
      "20:00",
      "22:00",
      "23:59"
    ],
    "hourlyMinutes": [
      5,
      10,
      30,
      45
    ],
    "dropRolls": 30,
    "blueRatePct": 80,
    "specialRatePct": 18,
    "goldRatePct": 2
  },
  "bosses": [
    {
      "id": 740,
      "name": "Huyền Giác Đại Sư",
      "faction": "shaolin",
      "tier": "major",
      "element": "kim",
      "sprite": "boss003",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          318,
          15
        ],
        [
          319,
          15
        ],
        [
          321,
          15
        ],
        [
          1055,
          20
        ],
        [
          1056,
          20
        ],
        [
          20,
          20
        ]
      ],
      "goldDrops": [
        "gold-1",
        "gold-2",
        "gold-3",
        "gold-4",
        "gold-5"
      ],
      "mapId": 320,
      "x": 10800,
      "y": 16040,
      "hp": 500000,
      "attackCooldown": 0.5,
      "skillLevelsFixed": true,
      "controlReduction": {
        "stun": 50,
        "cold": 50,
        "poison": 80,
        "hurt": 40
      },
      "damagePercent": 300
    },
    {
      "id": 1194,
      "name": "Thiếu Lâm Hộ Pháp",
      "faction": "shaolin",
      "tier": "newboss",
      "element": "kim",
      "sprite": "boss047",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          318,
          15
        ],
        [
          319,
          15
        ],
        [
          321,
          15
        ],
        [
          1057,
          20
        ]
      ],
      "goldDrops": [
        "gold-6",
        "gold-7",
        "gold-8",
        "gold-9",
        "gold-10"
      ],
      "mapId": 38,
      "x": 3280,
      "y": 4120,
      "attackCooldown": 0.5,
      "skillLevelsFixed": true
    },
    {
      "id": 512,
      "name": "Huyền Không Đại Sư",
      "faction": "shaolin",
      "tier": "minor",
      "element": "kim",
      "sprite": "enemy044",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          11,
          12
        ],
        [
          10,
          12
        ],
        [
          20,
          12
        ],
        [
          319,
          20
        ]
      ],
      "goldDrops": [
        "gold-11",
        "gold-12",
        "gold-13"
      ],
      "mapId": 92,
      "x": 9840,
      "y": 16600,
      "attackCooldown": 0.2,
      "skillLevelsFixed": true,
      "damagePercent": 300
    },
    {
      "id": 516,
      "name": "Tào Minh",
      "faction": "shaolin",
      "tier": "minor",
      "element": "kim",
      "sprite": "enemy122",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          19,
          12
        ],
        [
          20,
          20
        ],
        [
          321,
          20
        ]
      ],
      "goldDrops": [
        "gold-14",
        "gold-15"
      ],
      "mapId": 39,
      "x": 2544,
      "y": 3784,
      "attackCooldown": 0.5,
      "skillLevelsFixed": true
    },
    {
      "id": 566,
      "name": "Cổ Bách",
      "faction": "tianwang",
      "tier": "major",
      "element": "kim",
      "sprite": "boss018",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          322,
          15
        ],
        [
          323,
          15
        ],
        [
          40,
          15
        ]
      ],
      "goldDrops": [
        "gold-21",
        "gold-22",
        "gold-23",
        "gold-24",
        "gold-25"
      ],
      "mapId": 90,
      "x": 8272,
      "y": 14456,
      "attackCooldown": 0.5
    },
    {
      "id": 739,
      "name": "Vương Tá",
      "faction": "tianwang",
      "tier": "major",
      "element": "kim",
      "sprite": "boss024",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          325,
          15
        ],
        [
          323,
          15
        ],
        [
          40,
          15
        ]
      ],
      "goldDrops": [
        "gold-16",
        "gold-17",
        "gold-18",
        "gold-19",
        "gold-20"
      ],
      "mapId": 341,
      "x": 11856,
      "y": 13704,
      "attackCooldown": 0.5
    },
    {
      "id": 748,
      "name": "Hàn Mông",
      "faction": "tianwang",
      "tier": "major",
      "element": "kim",
      "sprite": "boss009",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          325,
          15
        ],
        [
          40,
          15
        ],
        [
          322,
          15
        ]
      ],
      "goldDrops": [
        "gold-26",
        "gold-27",
        "gold-28"
      ],
      "mapId": 41,
      "x": 2864,
      "y": 11320,
      "attackCooldown": 0.5
    },
    {
      "id": 1193,
      "name": "Thiên Vương Thống Lĩnh",
      "faction": "tianwang",
      "tier": "newboss",
      "element": "kim",
      "sprite": "boss046",
      "level": 200,
      "enabled": true,
      "skills": [
        [
          322,
          15
        ],
        [
          323,
          15
        ],
        [
          325,
          15
        ],
        [
          1060,
          20
        ]
      ],
      "goldDrops": [
        "gold-29",
        "gold-30"
      ],
      "mapId": 68,
      "x": 6832,
      "y": 5528,
      "attackCooldown": 0.5,
      "skillLevelsFixed": true
    },
    {
      "id": 517,
      "name": "Tào Chân",
      "faction": "tianwang",
      "tier": "minor",
      "element": "kim",
      "sprite": "enemy126",
      "level": 200,
      "enabled": true,
      "skills": [
        [
          35,
          12
        ],
        [
          40,
          12
        ],
        [
          29,
          12
        ]
      ],
      "goldDrops": [],
      "mapId": 40,
      "x": 2704,
      "y": 520,
      "attackCooldown": 0.5
    },
    {
      "id": 741,
      "name": "Đường Bất Nhiễm",
      "faction": "tangmen",
      "tier": "major",
      "element": "moc",
      "sprite": "boss019",
      "level": 200,
      "enabled": true,
      "skills": [
        [
          302,
          15
        ],
        [
          339,
          15
        ],
        [
          342,
          15
        ]
      ],
      "goldDrops": [
        "gold-71",
        "gold-72",
        "gold-73",
        "gold-74",
        "gold-75"
      ],
      "mapId": 340,
      "x": 21232,
      "y": 12392,
      "attackCooldown": 0.5
    },
    {
      "id": 1195,
      "name": "Đường Môn Trưởng Lão",
      "faction": "tangmen",
      "tier": "newboss",
      "element": "moc",
      "sprite": "boss048",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          302,
          15
        ],
        [
          339,
          15
        ],
        [
          342,
          15
        ]
      ],
      "goldDrops": [
        "gold-76",
        "gold-77",
        "gold-78",
        "gold-79",
        "gold-80"
      ],
      "mapId": 26,
      "x": 2576,
      "y": 712,
      "attackCooldown": 0.5
    },
    {
      "id": 523,
      "name": "Liễu Thanh Thanh",
      "faction": "tangmen",
      "tier": "minor",
      "element": "moc",
      "sprite": "enemy173",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          302,
          12
        ],
        [
          303,
          12
        ],
        [
          342,
          12
        ]
      ],
      "goldDrops": [
        "gold-81",
        "gold-82",
        "gold-83",
        "gold-84",
        "gold-85"
      ],
      "mapId": 26,
      "x": 3035,
      "y": 570,
      "attackCooldown": 0.5
    },
    {
      "id": 522,
      "name": "Đường Phong",
      "faction": "tangmen",
      "tier": "minor",
      "element": "moc",
      "sprite": "enemy157",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          249,
          12
        ],
        [
          58,
          12
        ],
        [
          45,
          12
        ]
      ],
      "goldDrops": [
        "gold-86",
        "gold-87",
        "gold-88",
        "gold-89",
        "gold-90"
      ],
      "mapId": 320,
      "x": 9297,
      "y": 16085,
      "attackCooldown": 0.5
    },
    {
      "id": 521,
      "name": "Thi Thanh",
      "faction": "tangmen",
      "tier": "minor",
      "element": "moc",
      "sprite": "enemy146",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          58,
          12
        ],
        [
          302,
          12
        ]
      ],
      "goldDrops": [],
      "mapId": 19,
      "x": 11664,
      "y": 1368,
      "attackCooldown": 0.5
    },
    {
      "id": 514,
      "name": "Lý Nguyên Khánh",
      "faction": "tangmen",
      "tier": "minor",
      "element": "moc",
      "sprite": "enemy088",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          54,
          12
        ],
        [
          50,
          12
        ],
        [
          45,
          12
        ]
      ],
      "goldDrops": [],
      "mapId": 3,
      "x": 1424,
      "y": 7704,
      "attackCooldown": 0.5
    },
    {
      "id": 582,
      "name": "Lam Y Y",
      "faction": "wudu",
      "tier": "major",
      "element": "moc",
      "sprite": "boss008",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          353,
          15
        ],
        [
          355,
          15
        ],
        [
          71,
          15
        ]
      ],
      "goldDrops": [
        "gold-56",
        "gold-57",
        "gold-58",
        "gold-59",
        "gold-60"
      ],
      "mapId": 74,
      "x": 9552,
      "y": 264,
      "attackCooldown": 0.5
    },
    {
      "id": 742,
      "name": "Bạch Doanh Doanh",
      "faction": "wudu",
      "tier": "major",
      "element": "moc",
      "sprite": "boss007",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          353,
          15
        ],
        [
          355,
          15
        ],
        [
          71,
          15
        ]
      ],
      "goldDrops": [
        "gold-61",
        "gold-62",
        "gold-63",
        "gold-64",
        "gold-65"
      ],
      "mapId": 193,
      "x": 592,
      "y": 5896,
      "attackCooldown": 0.5
    },
    {
      "id": 1196,
      "name": "Ngũ Độc Tà Tôn",
      "faction": "wudu",
      "tier": "newboss",
      "element": "moc",
      "sprite": "boss049",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          353,
          15
        ],
        [
          355,
          15
        ],
        [
          71,
          15
        ]
      ],
      "goldDrops": [
        "gold-66",
        "gold-67",
        "gold-68",
        "gold-69",
        "gold-70"
      ],
      "mapId": 179,
      "x": 14576,
      "y": 12936,
      "attackCooldown": 0.5
    },
    {
      "id": 743,
      "name": "Thanh Tuyệt Sư Thái",
      "faction": "emei",
      "tier": "major",
      "element": "thuy",
      "sprite": "boss004",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          328,
          15
        ],
        [
          380,
          15
        ],
        [
          88,
          15
        ]
      ],
      "goldDrops": [
        "gold-31",
        "gold-32",
        "gold-33",
        "gold-34",
        "gold-35"
      ],
      "mapId": 21,
      "x": 32848,
      "y": 20872,
      "attackCooldown": 0.5
    },
    {
      "id": 568,
      "name": "Hà Liên Phiêu",
      "faction": "emei",
      "tier": "major",
      "element": "thuy",
      "sprite": "boss002",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          328,
          15
        ],
        [
          380,
          15
        ],
        [
          91,
          15
        ]
      ],
      "goldDrops": [
        "gold-36",
        "gold-37",
        "gold-38",
        "gold-39",
        "gold-40"
      ],
      "mapId": 23,
      "x": 5296,
      "y": 680,
      "attackCooldown": 0.5
    },
    {
      "id": 1197,
      "name": "Nga My Chưởng Giáo",
      "faction": "emei",
      "tier": "newboss",
      "element": "thuy",
      "sprite": "boss050",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          328,
          15
        ],
        [
          380,
          15
        ],
        [
          91,
          15
        ]
      ],
      "goldDrops": [
        "gold-41",
        "gold-42",
        "gold-43",
        "gold-44",
        "gold-45"
      ],
      "mapId": 22,
      "x": 10832,
      "y": 3960,
      "attackCooldown": 0.5
    },
    {
      "id": 513,
      "name": "Diệu Như",
      "faction": "emei",
      "tier": "minor",
      "element": "thuy",
      "sprite": "enemy056",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          88,
          12
        ],
        [
          91,
          12
        ]
      ],
      "goldDrops": [],
      "mapId": 24,
      "x": 12496,
      "y": 11096,
      "attackCooldown": 0.5
    },
    {
      "id": 567,
      "name": "Chung Linh Tú",
      "faction": "cuiyan",
      "tier": "major",
      "element": "thuy",
      "sprite": "boss005",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          336,
          15
        ],
        [
          337,
          15
        ],
        [
          108,
          15
        ]
      ],
      "goldDrops": [
        "gold-51",
        "gold-52",
        "gold-53",
        "gold-54",
        "gold-55"
      ],
      "mapId": 167,
      "x": 18000,
      "y": 13960,
      "attackCooldown": 0.5
    },
    {
      "id": 744,
      "name": "Yến Hiểu Tranh",
      "faction": "cuiyan",
      "tier": "major",
      "element": "thuy",
      "sprite": "boss023",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          336,
          15
        ],
        [
          337,
          15
        ],
        [
          108,
          15
        ]
      ],
      "goldDrops": [
        "gold-46",
        "gold-47",
        "gold-48",
        "gold-49",
        "gold-50"
      ],
      "mapId": 342,
      "x": 11824,
      "y": 14856,
      "attackCooldown": 0.5
    },
    {
      "id": 1198,
      "name": "Thúy Yên Tiên Tử",
      "faction": "cuiyan",
      "tier": "newboss",
      "element": "thuy",
      "sprite": "boss051",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          336,
          15
        ],
        [
          337,
          15
        ],
        [
          108,
          15
        ]
      ],
      "goldDrops": [],
      "mapId": 70,
      "x": 2096,
      "y": 4424,
      "attackCooldown": 0.5
    },
    {
      "id": 583,
      "name": "Mạnh Thương Lương",
      "faction": "gaibang",
      "tier": "major",
      "element": "hoa",
      "sprite": "boss012",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          357,
          15
        ],
        [
          359,
          15
        ],
        [
          128,
          15
        ]
      ],
      "goldDrops": [
        "gold-91",
        "gold-92",
        "gold-93",
        "gold-94"
      ],
      "mapId": 224,
      "x": 12560,
      "y": 1640,
      "attackCooldown": 0.5
    },
    {
      "id": 745,
      "name": "Hà Nhân Ngã",
      "faction": "gaibang",
      "tier": "major",
      "element": "hoa",
      "sprite": "boss013",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          357,
          15
        ],
        [
          359,
          15
        ],
        [
          128,
          20
        ],
        [
          1073,
          20
        ],
        [
          1074,
          20
        ]
      ],
      "goldDrops": [
        "gold-96",
        "gold-97",
        "gold-98",
        "gold-99"
      ],
      "mapId": 336,
      "x": 3344,
      "y": 2216,
      "attackCooldown": 0.5,
      "hp": 500000,
      "skillLevelsFixed": true,
      "controlReduction": {
        "hurt": 80,
        "cold": 40,
        "stun": 40,
        "poison": 40
      }
    },
    {
      "id": 1199,
      "name": "Cái Bang Trưởng Lão",
      "faction": "gaibang",
      "tier": "newboss",
      "element": "hoa",
      "sprite": "boss052",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          357,
          15
        ],
        [
          359,
          15
        ],
        [
          128,
          15
        ]
      ],
      "goldDrops": [
        "gold-95",
        "gold-100"
      ],
      "mapId": 195,
      "x": 37392,
      "y": 10648,
      "attackCooldown": 0.5
    },
    {
      "id": 515,
      "name": "Bành Liên Ân",
      "faction": "gaibang",
      "tier": "minor",
      "element": "hoa",
      "sprite": "enemy105",
      "level": 148,
      "enabled": true,
      "skills": [
        [
          128,
          12
        ],
        [
          122,
          12
        ]
      ],
      "goldDrops": [],
      "mapId": 56,
      "x": 6000,
      "y": 1064,
      "attackCooldown": 0.5
    },
    {
      "id": 563,
      "name": "Gia Luật Tị Ly",
      "faction": "tianren",
      "tier": "major",
      "element": "hoa",
      "sprite": "boss011",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          361,
          15
        ],
        [
          362,
          15
        ],
        [
          148,
          15
        ]
      ],
      "goldDrops": [
        "gold-101",
        "gold-102",
        "gold-103",
        "gold-104",
        "gold-105"
      ],
      "mapId": 319,
      "x": 2704,
      "y": 13624,
      "attackCooldown": 0.5
    },
    {
      "id": 564,
      "name": "Hoàn Nhan Tuyết Y",
      "faction": "tianren",
      "tier": "major",
      "element": "hoa",
      "sprite": "boss014",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          361,
          15
        ],
        [
          141,
          15
        ],
        [
          148,
          15
        ]
      ],
      "goldDrops": [
        "gold-106",
        "gold-107",
        "gold-108",
        "gold-109",
        "gold-110"
      ],
      "mapId": 7,
      "x": 4400,
      "y": 1512,
      "attackCooldown": 0.5
    },
    {
      "id": 565,
      "name": "Đoan Mộc Duệ",
      "faction": "tianren",
      "tier": "major",
      "element": "hoa",
      "sprite": "boss015",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          361,
          15
        ],
        [
          362,
          15
        ],
        [
          148,
          15
        ]
      ],
      "goldDrops": [
        "gold-111",
        "gold-112",
        "gold-113",
        "gold-114",
        "gold-115"
      ],
      "mapId": 50,
      "x": 4816,
      "y": 3848,
      "attackCooldown": 0.5
    },
    {
      "id": 1200,
      "name": "Thiên Nhẫn Pháp Vương",
      "faction": "tianren",
      "tier": "newboss",
      "element": "hoa",
      "sprite": "boss053",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          361,
          15
        ],
        [
          362,
          15
        ],
        [
          148,
          15
        ]
      ],
      "goldDrops": [],
      "mapId": 14,
      "x": 6608,
      "y": 2280,
      "attackCooldown": 0.5
    },
    {
      "id": 518,
      "name": "Tào Sảng",
      "faction": "tianren",
      "tier": "minor",
      "element": "hoa",
      "sprite": "enemy130",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          148,
          12
        ],
        [
          138,
          12
        ],
        [
          141,
          12
        ]
      ],
      "goldDrops": [],
      "mapId": 5,
      "x": 7632,
      "y": 696,
      "attackCooldown": 0.5
    },
    {
      "id": 562,
      "name": "Đạo Thanh Chân Nhân",
      "faction": "wudang",
      "tier": "major",
      "element": "tho",
      "sprite": "boss001",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          365,
          15
        ],
        [
          368,
          15
        ],
        [
          164,
          15
        ]
      ],
      "goldDrops": [
        "gold-121",
        "gold-122",
        "gold-123",
        "gold-124",
        "gold-125"
      ],
      "mapId": 6,
      "x": 6256,
      "y": 7688,
      "attackCooldown": 0.5
    },
    {
      "id": 746,
      "name": "Đơn Tư Nam",
      "faction": "wudang",
      "tier": "major",
      "element": "tho",
      "sprite": "boss022",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          368,
          15
        ],
        [
          365,
          15
        ],
        [
          165,
          15
        ]
      ],
      "goldDrops": [
        "gold-116",
        "gold-117",
        "gold-118",
        "gold-119",
        "gold-120"
      ],
      "mapId": 93,
      "x": 5520,
      "y": 696,
      "attackCooldown": 0.5
    },
    {
      "id": 1201,
      "name": "Võ Đang Chân Nhân",
      "faction": "wudang",
      "tier": "newboss",
      "element": "tho",
      "sprite": "boss054",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          365,
          15
        ],
        [
          368,
          15
        ],
        [
          165,
          15
        ]
      ],
      "goldDrops": [],
      "mapId": 4,
      "x": 8880,
      "y": 8808,
      "attackCooldown": 0.5
    },
    {
      "id": 511,
      "name": "Trương Tông Chính",
      "faction": "wudang",
      "tier": "minor",
      "element": "tho",
      "sprite": "enemy003",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          164,
          12
        ],
        [
          165,
          12
        ]
      ],
      "goldDrops": [],
      "mapId": 43,
      "x": 8880,
      "y": 1752,
      "attackCooldown": 0.5
    },
    {
      "id": 747,
      "name": "Tuyền Cơ Tử",
      "faction": "kunlun",
      "tier": "major",
      "element": "tho",
      "sprite": "boss017",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          372,
          15
        ],
        [
          375,
          15
        ],
        [
          182,
          15
        ]
      ],
      "goldDrops": [
        "gold-126",
        "gold-127",
        "gold-128",
        "gold-129",
        "gold-130"
      ],
      "mapId": 122,
      "x": 7920,
      "y": 4552,
      "attackCooldown": 0.5
    },
    {
      "id": 1202,
      "name": "Côn Lôn Thiên Sư",
      "faction": "kunlun",
      "tier": "newboss",
      "element": "tho",
      "sprite": "boss055",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          372,
          15
        ],
        [
          375,
          15
        ],
        [
          182,
          15
        ]
      ],
      "goldDrops": [
        "gold-131",
        "gold-132",
        "gold-133",
        "gold-134",
        "gold-135"
      ],
      "mapId": 2,
      "x": 1648,
      "y": 11352,
      "attackCooldown": 0.5
    },
    {
      "id": 519,
      "name": "Tào Khiêm",
      "faction": "kunlun",
      "tier": "minor",
      "element": "tho",
      "sprite": "enemy136",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          172,
          12
        ],
        [
          182,
          12
        ],
        [
          169,
          12
        ]
      ],
      "goldDrops": [
        "gold-136",
        "gold-137",
        "gold-138",
        "gold-139",
        "gold-140"
      ],
      "mapId": 224,
      "x": 11800,
      "y": 2200,
      "attackCooldown": 0.5
    },
    {
      "id": 1364,
      "name": "Thanh Liên Tử",
      "faction": "special",
      "tier": "major",
      "element": "tho",
      "sprite": "boss016",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          375,
          15
        ],
        [
          357,
          15
        ],
        [
          40,
          15
        ]
      ],
      "goldDrops": [],
      "mapId": 340,
      "x": 19500,
      "y": 11800,
      "attackCooldown": 0.5
    },
    {
      "id": 10031,
      "name": "Kim Miêu Vương",
      "faction": "special",
      "tier": "special",
      "element": "kim",
      "sprite": "ani049",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          197,
          10
        ],
        [
          322,
          8
        ],
        [
          80,
          10
        ]
      ],
      "goldDrops": [],
      "mapId": 140,
      "x": 5280,
      "y": 9600,
      "attackCooldown": 0.5
    },
    {
      "id": 520,
      "name": "Tào Lực",
      "faction": "special",
      "tier": "minor",
      "element": "hoa",
      "sprite": "enemy138",
      "level": 150,
      "enabled": true,
      "skills": [
        [
          93,
          12
        ],
        [
          178,
          12
        ],
        [
          141,
          12
        ]
      ],
      "goldDrops": [],
      "mapId": 14,
      "x": 6200,
      "y": 2600,
      "attackCooldown": 0.5
    }
  ]
};
