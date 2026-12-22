// Ports of loading offered to suppliers, grouped by region.
// The English name is what gets saved; the Chinese name is shown in the Chinese portal.
const GROUPS = [
  ['North China', [
    ['Tianjin', '天津'], ['Tianjin Xingang', '天津新港'], ['Qingdao', '青岛'], ['Dalian', '大连'], ['Yantai', '烟台'],
    ['Weihai', '威海'], ['Rizhao', '日照'], ['Longkou', '龙口'], ['Dongying', '东营'], ['Weifang', '潍坊'],
    ['Yingkou', '营口'], ['Jinzhou', '锦州'], ['Dandong', '丹东'], ['Qinhuangdao', '秦皇岛'], ['Tangshan', '唐山'],
    ['Caofeidian', '曹妃甸'], ['Jingtang', '京唐'], ['Huanghua', '黄骅']
  ]],
  ['East China', [
    ['Shanghai', '上海'], ['Ningbo', '宁波'], ['Zhoushan', '舟山'], ['Wenzhou', '温州'], ['Taizhou (Zhejiang)', '台州'],
    ['Jiaxing', '嘉兴'], ['Zhapu', '乍浦'], ['Lianyungang', '连云港'], ['Nantong', '南通'], ['Taicang', '太仓'],
    ['Zhangjiagang', '张家港'], ['Changshu', '常熟'], ['Jiangyin', '江阴'], ['Nanjing', '南京'], ['Zhenjiang', '镇江'],
    ['Yangzhou', '扬州'], ['Changzhou', '常州'], ['Suzhou', '苏州'], ['Yancheng', '盐城']
  ]],
  ['Southeast China', [
    ['Xiamen', '厦门'], ['Fuzhou', '福州'], ['Quanzhou', '泉州'], ['Putian', '莆田'], ['Zhangzhou', '漳州'], ['Ningde', '宁德']
  ]],
  ['South China', [
    ['Shenzhen', '深圳'], ['Yantian', '盐田'], ['Shekou', '蛇口'], ['Chiwan', '赤湾'], ['Da Chan Bay', '大铲湾'],
    ['Guangzhou', '广州'], ['Nansha', '南沙'], ['Huangpu', '黄埔'], ['Dongguan', '东莞'], ['Foshan', '佛山'],
    ['Shunde', '顺德'], ['Zhongshan', '中山'], ['Zhuhai', '珠海'], ['Jiangmen', '江门'], ['Huizhou', '惠州'],
    ['Shantou', '汕头'], ['Shanwei', '汕尾'], ['Chaozhou', '潮州'], ['Jieyang', '揭阳'], ['Yangjiang', '阳江'],
    ['Maoming', '茂名'], ['Zhanjiang', '湛江'], ['Zhaoqing', '肇庆'], ['Qingyuan', '清远']
  ]],
  ['Southwest China & Hainan', [
    ['Qinzhou', '钦州'], ['Beihai', '北海'], ['Fangchenggang', '防城港'], ['Nanning', '南宁'], ['Wuzhou', '梧州'],
    ['Guigang', '贵港'], ['Haikou', '海口'], ['Yangpu', '洋浦'], ['Sanya', '三亚']
  ]],
  ['Yangtze River & inland', [
    ['Wuhan', '武汉'], ['Chongqing', '重庆'], ['Yichang', '宜昌'], ['Jiujiang', '九江'], ['Nanchang', '南昌'],
    ['Wuhu', '芜湖'], ['Anqing', '安庆'], ['Ma\'anshan', '马鞍山'], ['Tongling', '铜陵'], ['Hefei', '合肥'],
    ['Yueyang', '岳阳'], ['Changsha', '长沙'], ['Luzhou', '泸州'], ['Yibin', '宜宾'], ['Chengdu', '成都'],
    ['Zhengzhou', '郑州'], ['Xi\'an', '西安'], ['Yiwu', '义乌'], ['Kunming', '昆明'], ['Urumqi', '乌鲁木齐']
  ]],
  ['Hong Kong, Macau & Taiwan', [
    ['Hong Kong', '香港'], ['Macau', '澳门'], ['Kaohsiung', '高雄'], ['Keelung', '基隆'], ['Taichung', '台中'], ['Taipei', '台北']
  ]],
  ['Airports (air freight)', [
    ['Shanghai Pudong Airport (PVG)', '上海浦东机场 (PVG)'], ['Beijing Capital Airport (PEK)', '北京首都机场 (PEK)'],
    ['Beijing Daxing Airport (PKX)', '北京大兴机场 (PKX)'], ['Guangzhou Baiyun Airport (CAN)', '广州白云机场 (CAN)'],
    ['Shenzhen Bao\'an Airport (SZX)', '深圳宝安机场 (SZX)'], ['Hong Kong Airport (HKG)', '香港机场 (HKG)'],
    ['Hangzhou Xiaoshan Airport (HGH)', '杭州萧山机场 (HGH)'], ['Ningbo Lishe Airport (NGB)', '宁波栎社机场 (NGB)'],
    ['Xiamen Gaoqi Airport (XMN)', '厦门高崎机场 (XMN)'], ['Qingdao Jiaodong Airport (TAO)', '青岛胶东机场 (TAO)'],
    ['Tianjin Binhai Airport (TSN)', '天津滨海机场 (TSN)'], ['Chengdu Tianfu Airport (TFU)', '成都天府机场 (TFU)'],
    ['Chongqing Jiangbei Airport (CKG)', '重庆江北机场 (CKG)'], ['Zhengzhou Xinzheng Airport (CGO)', '郑州新郑机场 (CGO)'],
    ['Nanjing Lukou Airport (NKG)', '南京禄口机场 (NKG)'], ['Wuhan Tianhe Airport (WUH)', '武汉天河机场 (WUH)'],
    ['Kunming Changshui Airport (KMG)', '昆明长水机场 (KMG)'], ['Taipei Taoyuan Airport (TPE)', '台北桃园机场 (TPE)']
  ]],
  ['Other Asia', [
    ['Hai Phong', '海防'], ['Ho Chi Minh City (Cat Lai)', '胡志明市 (吉莱)'], ['Da Nang', '岘港'], ['Laem Chabang', '林查班'],
    ['Bangkok', '曼谷'], ['Port Klang', '巴生港'], ['Penang', '槟城'], ['Tanjung Pelepas', '丹戎帕拉帕斯'], ['Singapore', '新加坡'],
    ['Jakarta (Tanjung Priok)', '雅加达 (丹戎不碌)'], ['Surabaya', '泗水'], ['Manila', '马尼拉'], ['Busan', '釜山'],
    ['Incheon', '仁川'], ['Tokyo', '东京'], ['Yokohama', '横滨'], ['Osaka', '大阪'], ['Kobe', '神户'], ['Nagoya', '名古屋'],
    ['Chittagong', '吉大港'], ['Colombo', '科伦坡'], ['Karachi', '卡拉奇'], ['Jebel Ali (Dubai)', '杰贝阿里 (迪拜)'],
    ['Istanbul (Ambarli)', '伊斯坦布尔 (安巴利)'], ['Mersin', '梅尔辛']
  ]]
]

export const PORT_GROUPS = GROUPS.map(([group, ports]) => ({ group, ports: ports.map(([name, zh]) => ({ name, zh })) }))
export const ALL_PORTS = PORT_GROUPS.flatMap((g) => g.ports.map((p) => ({ ...p, group: g.group })))
export const POPULAR_PORTS = ['Shanghai', 'Ningbo', 'Shenzhen', 'Yantian', 'Shekou', 'Guangzhou', 'Nansha', 'Qingdao', 'Xiamen', 'Tianjin', 'Dalian', 'Hong Kong']
export const portZh = (name) => ALL_PORTS.find((p) => p.name.toLowerCase() === String(name || '').toLowerCase())?.zh
