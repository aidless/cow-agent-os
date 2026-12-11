// 中国主要城市经纬度数据库 — 吠陀占星精确排盘需要经纬度
// 数据来源：百度百科 / 高德地图公开数据
const CITY_DATABASE = [
  // 直辖市
  { name: '北京', pinyin: 'Beijing', lat: 39.9042, lon: 116.4074, tz: 'Asia/Shanghai' },
  { name: '上海', pinyin: 'Shanghai', lat: 31.2304, lon: 121.4737, tz: 'Asia/Shanghai' },
  { name: '天津', pinyin: 'Tianjin', lat: 39.0842, lon: 117.2009, tz: 'Asia/Shanghai' },
  { name: '重庆', pinyin: 'Chongqing', lat: 29.5630, lon: 106.5516, tz: 'Asia/Shanghai' },

  // 山东省
  { name: '济南', pinyin: 'Jinan', lat: 36.6512, lon: 117.1201, tz: 'Asia/Shanghai' },
  { name: '青岛', pinyin: 'Qingdao', lat: 36.0671, lon: 120.3826, tz: 'Asia/Shanghai' },
  { name: '烟台', pinyin: 'Yantai', lat: 37.4638, lon: 121.4478, tz: 'Asia/Shanghai' },
  { name: '潍坊', pinyin: 'Weifang', lat: 36.7068, lon: 119.1619, tz: 'Asia/Shanghai' },
  { name: '淄博', pinyin: 'Zibo', lat: 36.8131, lon: 118.0548, tz: 'Asia/Shanghai' },
  { name: '泰安', pinyin: 'Taian', lat: 36.1939, lon: 117.1284, tz: 'Asia/Shanghai' },
  { name: '临沂', pinyin: 'Linyi', lat: 35.1042, lon: 118.3564, tz: 'Asia/Shanghai' },
  { name: '济宁', pinyin: 'Jining', lat: 35.4147, lon: 116.5871, tz: 'Asia/Shanghai' },
  { name: '威海', pinyin: 'Weihai', lat: 37.5128, lon: 122.1201, tz: 'Asia/Shanghai' },
  { name: '日照', pinyin: 'Rizhao', lat: 35.4164, lon: 119.5269, tz: 'Asia/Shanghai' },
  { name: '东营', pinyin: 'Dongying', lat: 37.4337, lon: 118.6747, tz: 'Asia/Shanghai' },

  // 江苏省
  { name: '南京', pinyin: 'Nanjing', lat: 32.0603, lon: 118.7969, tz: 'Asia/Shanghai' },
  { name: '苏州', pinyin: 'Suzhou', lat: 31.2989, lon: 120.5853, tz: 'Asia/Shanghai' },
  { name: '无锡', pinyin: 'Wuxi', lat: 31.4912, lon: 120.3119, tz: 'Asia/Shanghai' },
  { name: '常州', pinyin: 'Changzhou', lat: 31.7728, lon: 119.9469, tz: 'Asia/Shanghai' },
  { name: '徐州', pinyin: 'Xuzhou', lat: 34.2044, lon: 117.2857, tz: 'Asia/Shanghai' },
  { name: '南通', pinyin: 'Nantong', lat: 31.9803, lon: 120.8943, tz: 'Asia/Shanghai' },
  { name: '连云港', pinyin: 'Lianyungang', lat: 34.5970, lon: 119.2216, tz: 'Asia/Shanghai' },
  { name: '盐城', pinyin: 'Yancheng', lat: 33.3500, lon: 120.1633, tz: 'Asia/Shanghai' },
  { name: '扬州', pinyin: 'Yangzhou', lat: 32.3947, lon: 119.4124, tz: 'Asia/Shanghai' },
  { name: '镇江', pinyin: 'Zhenjiang', lat: 32.1885, lon: 119.4250, tz: 'Asia/Shanghai' },
  { name: '淮安', pinyin: 'Huaian', lat: 33.6100, lon: 119.0149, tz: 'Asia/Shanghai' },

  // 浙江省
  { name: '杭州', pinyin: 'Hangzhou', lat: 30.2741, lon: 120.1551, tz: 'Asia/Shanghai' },
  { name: '宁波', pinyin: 'Ningbo', lat: 29.8683, lon: 121.5440, tz: 'Asia/Shanghai' },
  { name: '温州', pinyin: 'Wenzhou', lat: 27.9938, lon: 120.6993, tz: 'Asia/Shanghai' },
  { name: '嘉兴', pinyin: 'Jiaxing', lat: 30.7522, lon: 120.7506, tz: 'Asia/Shanghai' },
  { name: '湖州', pinyin: 'Huzhou', lat: 30.8932, lon: 120.0875, tz: 'Asia/Shanghai' },
  { name: '绍兴', pinyin: 'Shaoxing', lat: 30.0298, lon: 120.5832, tz: 'Asia/Shanghai' },
  { name: '金华', pinyin: 'Jinhua', lat: 29.0784, lon: 119.6473, tz: 'Asia/Shanghai' },
  { name: '衢州', pinyin: 'Quzhou', lat: 28.9359, lon: 118.8593, tz: 'Asia/Shanghai' },
  { name: '舟山', pinyin: 'Zhoushan', lat: 29.9853, lon: 122.2072, tz: 'Asia/Shanghai' },
  { name: '台州', pinyin: 'Taizhou', lat: 28.6560, lon: 121.4208, tz: 'Asia/Shanghai' },
  { name: '丽水', pinyin: 'Lishui', lat: 28.4517, lon: 119.9229, tz: 'Asia/Shanghai' },

  // 广东省
  { name: '广州', pinyin: 'Guangzhou', lat: 23.1291, lon: 113.2644, tz: 'Asia/Shanghai' },
  { name: '深圳', pinyin: 'Shenzhen', lat: 22.5431, lon: 114.0579, tz: 'Asia/Shanghai' },
  { name: '珠海', pinyin: 'Zhuhai', lat: 22.2710, lon: 113.5767, tz: 'Asia/Shanghai' },
  { name: '汕头', pinyin: 'Shantou', lat: 23.3535, lon: 116.6818, tz: 'Asia/Shanghai' },
  { name: '佛山', pinyin: 'Foshan', lat: 23.0218, lon: 113.1219, tz: 'Asia/Shanghai' },
  { name: '东莞', pinyin: 'Dongguan', lat: 23.0207, lon: 113.7518, tz: 'Asia/Shanghai' },
  { name: '中山', pinyin: 'Zhongshan', lat: 22.5176, lon: 113.3927, tz: 'Asia/Shanghai' },
  { name: '惠州', pinyin: 'Huizhou', lat: 23.1115, lon: 114.4161, tz: 'Asia/Shanghai' },

  // 京津冀 + 北方
  { name: '石家庄', pinyin: 'Shijiazhuang', lat: 38.0428, lon: 114.5149, tz: 'Asia/Shanghai' },
  { name: '太原', pinyin: 'Taiyuan', lat: 37.8706, lon: 112.5489, tz: 'Asia/Shanghai' },
  { name: '呼和浩特', pinyin: 'Hohhot', lat: 40.8414, lon: 111.7519, tz: 'Asia/Shanghai' },
  { name: '沈阳', pinyin: 'Shenyang', lat: 41.8057, lon: 123.4315, tz: 'Asia/Shanghai' },
  { name: '大连', pinyin: 'Dalian', lat: 38.9140, lon: 121.6147, tz: 'Asia/Shanghai' },
  { name: '长春', pinyin: 'Changchun', lat: 43.8868, lon: 125.3245, tz: 'Asia/Shanghai' },
  { name: '哈尔滨', pinyin: 'Harbin', lat: 45.8038, lon: 126.5350, tz: 'Asia/Shanghai' },
  { name: '西安', pinyin: 'Xian', lat: 34.3416, lon: 108.9398, tz: 'Asia/Shanghai' },
  { name: '兰州', pinyin: 'Lanzhou', lat: 36.0611, lon: 103.8343, tz: 'Asia/Shanghai' },
  { name: '银川', pinyin: 'Yinchuan', lat: 38.4872, lon: 106.2309, tz: 'Asia/Shanghai' },
  { name: '西宁', pinyin: 'Xining', lat: 36.6232, lon: 101.7804, tz: 'Asia/Shanghai' },
  { name: '乌鲁木齐', pinyin: 'Urumqi', lat: 43.8256, lon: 87.6168, tz: 'Asia/Shanghai' },

  // 中部
  { name: '郑州', pinyin: 'Zhengzhou', lat: 34.7466, lon: 113.6253, tz: 'Asia/Shanghai' },
  { name: '武汉', pinyin: 'Wuhan', lat: 30.5928, lon: 114.3055, tz: 'Asia/Shanghai' },
  { name: '长沙', pinyin: 'Changsha', lat: 28.2282, lon: 112.9388, tz: 'Asia/Shanghai' },
  { name: '南昌', pinyin: 'Nanchang', lat: 28.6820, lon: 115.8579, tz: 'Asia/Shanghai' },
  { name: '合肥', pinyin: 'Hefei', lat: 31.8206, lon: 117.2272, tz: 'Asia/Shanghai' },
  { name: '南昌', pinyin: 'Nanchang', lat: 28.6820, lon: 115.8579, tz: 'Asia/Shanghai' },
  { name: '太原', pinyin: 'Taiyuan', lat: 37.8706, lon: 112.5489, tz: 'Asia/Shanghai' },

  // 西南
  { name: '成都', pinyin: 'Chengdu', lat: 30.5728, lon: 104.0668, tz: 'Asia/Shanghai' },
  { name: '昆明', pinyin: 'Kunming', lat: 24.8801, lon: 102.8329, tz: 'Asia/Shanghai' },
  { name: '贵阳', pinyin: 'Guiyang', lat: 26.6470, lon: 106.6302, tz: 'Asia/Shanghai' },
  { name: '拉萨', pinyin: 'Lhasa', lat: 29.6500, lon: 91.1700, tz: 'Asia/Shanghai' },
  { name: '南宁', pinyin: 'Nanning', lat: 22.8170, lon: 108.3669, tz: 'Asia/Shanghai' },

  // 东南
  { name: '福州', pinyin: 'Fuzhou', lat: 26.0745, lon: 119.2965, tz: 'Asia/Shanghai' },
  { name: '厦门', pinyin: 'Xiamen', lat: 24.4798, lon: 118.0894, tz: 'Asia/Shanghai' },
  { name: '泉州', pinyin: 'Quanzhou', lat: 24.8741, lon: 118.6757, tz: 'Asia/Shanghai' },
  { name: '海口', pinyin: 'Haikou', lat: 20.0444, lon: 110.1992, tz: 'Asia/Shanghai' },
  { name: '三亚', pinyin: 'Sanya', lat: 18.2528, lon: 109.5119, tz: 'Asia/Shanghai' },

  // 国际主要城市
  { name: '香港', pinyin: 'Hong Kong', lat: 22.3193, lon: 114.1694, tz: 'Asia/Hong_Kong' },
  { name: '澳门', pinyin: 'Macau', lat: 22.1987, lon: 113.5439, tz: 'Asia/Macau' },
  { name: '台北', pinyin: 'Taipei', lat: 25.0330, lon: 121.5654, tz: 'Asia/Taipei' },
  { name: '东京', pinyin: 'Tokyo', lat: 35.6762, lon: 139.6503, tz: 'Asia/Tokyo' },
  { name: '首尔', pinyin: 'Seoul', lat: 37.5665, lon: 126.9780, tz: 'Asia/Seoul' },
  { name: '新加坡', pinyin: 'Singapore', lat: 1.3521, lon: 103.8198, tz: 'Asia/Singapore' },
  { name: '曼谷', pinyin: 'Bangkok', lat: 13.7563, lon: 100.5018, tz: 'Asia/Bangkok' },
  { name: '吉隆坡', pinyin: 'Kuala Lumpur', lat: 3.1390, lon: 101.6869, tz: 'Asia/Kuala_Lumpur' },
  { name: '孟买', pinyin: 'Mumbai', lat: 19.0760, lon: 72.8777, tz: 'Asia/Kolkata' },
  { name: '新德里', pinyin: 'New Delhi', lat: 28.6139, lon: 77.2090, tz: 'Asia/Kolkata' },
  { name: '加尔各答', pinyin: 'Kolkata', lat: 22.5726, lon: 88.3639, tz: 'Asia/Kolkata' },
  { name: '纽约', pinyin: 'New York', lat: 40.7128, lon: -74.0060, tz: 'America/New_York' },
  { name: '洛杉矶', pinyin: 'Los Angeles', lat: 34.0522, lon: -118.2437, tz: 'America/Los_Angeles' },
  { name: '旧金山', pinyin: 'San Francisco', lat: 37.7749, lon: -122.4194, tz: 'America/Los_Angeles' },
  { name: '伦敦', pinyin: 'London', lat: 51.5074, lon: -0.1278, tz: 'Europe/London' },
  { name: '巴黎', pinyin: 'Paris', lat: 48.8566, lon: 2.3522, tz: 'Europe/Paris' },
  { name: '柏林', pinyin: 'Berlin', lat: 52.5200, lon: 13.4050, tz: 'Europe/Berlin' },
  { name: '悉尼', pinyin: 'Sydney', lat: -33.8688, lon: 151.2093, tz: 'Australia/Sydney' },
  { name: '墨尔本', pinyin: 'Melbourne', lat: -37.8136, lon: 144.9631, tz: 'Australia/Melbourne' },
  { name: '迪拜', pinyin: 'Dubai', lat: 25.2048, lon: 55.2708, tz: 'Asia/Dubai' },
  { name: '莫斯科', pinyin: 'Moscow', lat: 55.7558, lon: 37.6173, tz: 'Europe/Moscow' },
];

// 按首字母/拼音排序
CITY_DATABASE.sort((a, b) => {
  if (a.pinyin < b.pinyin) return -1;
  if (a.pinyin > b.pinyin) return 1;
  return 0;
});

// 导出
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CITY_DATABASE;
}
