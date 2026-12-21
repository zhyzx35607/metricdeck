import type { DashboardDataset, ScenarioId } from '../types/dashboard'

const BASE: Record<Exclude<ScenarioId, "finance" | "agent-eval" | "revenue-example">, DashboardDataset> = {
  'smart-campus': {
    id: 'smart-campus',
    title: '极光生态园区空间与能源驾驶舱',
    subtitle: '实时空间占用、微电网负载调度与暖通碳效遥测',
    organizationTag: '极光生态园区 · 电网运维',
    updatedAt: '2026-11-27 10:15:00 UTC',
    kpis: [
      {
        id: 'kpi-occupancy',
        label: '园区空间利用率',
        value: 84.6,
        unit: '%',
        decimals: 1,
        deltaPercent: 4.2,
        sparkline: [76.4, 78.1, 79.5, 81.0, 80.2, 82.8, 83.9, 84.6],
        accent: '#22d3ee'
      },
      {
        id: 'kpi-power',
        label: '微电网净需量',
        value: 3420,
        unit: 'kW',
        decimals: 0,
        deltaPercent: -3.8,
        inverseTrend: true,
        sparkline: [3790, 3710, 3660, 3590, 3540, 3490, 3455, 3420],
        accent: '#34d399'
      },
      {
        id: 'kpi-solar',
        label: '屋顶光伏发电占比',
        value: 41.8,
        unit: '%',
        decimals: 1,
        deltaPercent: 6.5,
        sparkline: [31.2, 33.0, 35.4, 36.8, 38.9, 40.1, 41.0, 41.8],
        accent: '#fbbf24'
      },
      {
        id: 'kpi-sla',
        label: '设施工单服务达标率',
        value: 98.4,
        unit: '%',
        decimals: 1,
        deltaPercent: 1.4,
        sparkline: [95.8, 96.2, 96.9, 97.1, 97.5, 97.9, 98.1, 98.4],
        accent: '#818cf8'
      }
    ],
    roseTitle: '功能区域空间分布',
    roseSubtitle: '以南丁格尔玫瑰图展示 168,000 平方米总建筑面积的空间分布',
    roseSectors: [
      {
        id: 'sec-rd',
        name: '研发洁净实验室',
        value: 54200,
        unit: 'm²',
        color: '#22d3ee',
        description: '精密原型开发与机器人验证区'
      },
      {
        id: 'sec-collab',
        name: '敏捷工作室',
        value: 41800,
        unit: 'm²',
        color: '#38bdf8',
        description: '灵活共享办公区与声学协作空间'
      },
      {
        id: 'sec-hub',
        name: '中庭与礼堂',
        value: 28600,
        unit: 'm²',
        color: '#818cf8',
        description: '会议厅、全员大会剧场与休息区'
      },
      {
        id: 'sec-energy',
        name: '热能与储能站',
        value: 23400,
        unit: 'm²',
        color: '#34d399',
        description: '电池储能室、热泵与中水回用设施'
      },
      {
        id: 'sec-logistics',
        name: '自动化装卸与交通区',
        value: 20000,
        unit: 'm²',
        color: '#f59e0b',
        description: 'AGV 调度通道与电动汽车充电枢纽'
      }
    ],
    trend: {
      title: '24 小时微电网负载与调度次数双轴趋势',
      subtitle: '主轴：暖通与设施负载（kW）· 次轴：自动维护调度次数',
      primaryLabel: '电网负载',
      primaryUnit: 'kW',
      secondaryLabel: '调度次数',
      secondaryUnit: 'ops/h',
      warningThreshold: 3850,
      points: [
        { timestamp: '00:00', primary: 2180, secondary: 8 },
        { timestamp: '03:00', primary: 1960, secondary: 5 },
        { timestamp: '06:00', primary: 2490, secondary: 14 },
        { timestamp: '09:00', primary: 3680, secondary: 32 },
        { timestamp: '12:00', primary: 3940, secondary: 39 },
        { timestamp: '15:00', primary: 3760, secondary: 29 },
        { timestamp: '18:00', primary: 3420, secondary: 24 },
        { timestamp: '21:00', primary: 2690, secondary: 13 }
      ]
    },
    spatialTitle: '园区楼宇空间热力矩阵',
    spatialSubtitle: '点击任一区块查看分项环境与空间占用遥测',
    spatialColumns: 4,
    spatialCells: [
      {
        id: 'blk-a1',
        code: 'PAV-A1',
        name: '北区光子实验室',
        zone: '北环区',
        utilization: 92.4,
        loadValue: 610,
        loadUnit: 'kW',
        capacityLabel: '442 / 478 个座位',
        subMetrics: [
          { label: '室内 CO₂', value: '612 ppm', status: 'elevated' },
          { label: '冷水机组 COP', value: '5.42', status: 'optimal' },
          { label: '洁净室压差 ΔP', value: '+18.5 Pa', status: 'optimal' }
        ]
      },
      {
        id: 'blk-a2',
        code: 'PAV-A2',
        name: '自主机器人实验区',
        zone: '北环区',
        utilization: 86.0,
        loadValue: 540,
        loadUnit: 'kW',
        capacityLabel: '310 / 360 个座位',
        subMetrics: [
          { label: '室内 CO₂', value: '535 ppm', status: 'optimal' },
          { label: '谐波总畸变率', value: '2.1%', status: 'optimal' },
          { label: '运行中的 AGV', value: '28 台', status: 'optimal' }
        ]
      },
      {
        id: 'blk-b1',
        code: 'PAV-B1',
        name: '云架构大楼',
        zone: '中央核心区',
        utilization: 79.5,
        loadValue: 485,
        loadUnit: 'kW',
        capacityLabel: '636 / 800 个座位',
        subMetrics: [
          { label: '室内 CO₂', value: '490 ppm', status: 'optimal' },
          { label: '自然采光利用率', value: '68%', status: 'optimal' },
          { label: '智能工位', value: '636 个已启用', status: 'optimal' }
        ]
      },
      {
        id: 'blk-b2',
        code: 'PAV-B2',
        name: '设计综合工作室',
        zone: '中央核心区',
        utilization: 73.2,
        loadValue: 320,
        loadUnit: 'kW',
        capacityLabel: '293 / 400 个座位',
        subMetrics: [
          { label: '室内 CO₂', value: '468 ppm', status: 'optimal' },
          { label: '平均噪声', value: '44 dBA', status: 'optimal' },
          { label: '协作舱预订数', value: '19 / 24', status: 'optimal' }
        ]
      },
      {
        id: 'blk-c1',
        code: 'PAV-C1',
        name: '高管会议中心',
        zone: '西侧露台区',
        utilization: 64.8,
        loadValue: 295,
        loadUnit: 'kW',
        capacityLabel: '389 / 600 个座位',
        subMetrics: [
          { label: '视听矩阵同步率', value: '99.98%', status: 'optimal' },
          { label: '新风量', value: '42 m³/h·p', status: 'optimal' },
          { label: '舞台照明', value: '节能场景', status: 'optimal' }
        ]
      },
      {
        id: 'blk-c2',
        code: 'PAV-C2',
        name: '生物材料温室',
        zone: '西侧露台区',
        utilization: 88.7,
        loadValue: 465,
        loadUnit: 'kW',
        capacityLabel: '213 / 240 个座位',
        subMetrics: [
          { label: '湿度控制', value: '48.0% RH', status: 'optimal' },
          { label: '通风柜风速', value: '0.52 m/s', status: 'elevated' },
          { label: '低温储存', value: '-79.8 °C', status: 'optimal' }
        ]
      },
      {
        id: 'blk-d1',
        code: 'PAV-D1',
        name: '电池储能微电网变电站',
        zone: '南侧公用设施区',
        utilization: 94.1,
        loadValue: 420,
        loadUnit: 'kW',
        capacityLabel: '18.8 / 20.0 MWh',
        subMetrics: [
          { label: '电芯最高温度', value: '33.4 °C', status: 'critical' },
          { label: '荷电状态', value: '94.1%', status: 'elevated' },
          { label: '电网频率', value: '50.01 Hz', status: 'optimal' }
        ]
      },
      {
        id: 'blk-d2',
        code: 'PAV-D2',
        name: '电动汽车 V2G 枢纽',
        zone: '南侧公用设施区',
        utilization: 58.3,
        loadValue: 285,
        loadUnit: 'kW',
        capacityLabel: '70 / 120 个车位',
        subMetrics: [
          { label: 'V2G 反向送电', value: '145 kW', status: 'optimal' },
          { label: '快速充电桩', value: '18 / 24', status: 'optimal' },
          { label: '队列等待时间', value: '0 min', status: 'optimal' }
        ]
      }
    ],
    alertsTitle: '实时遥测事件流',
    alerts: [
      {
        id: 'alt-101',
        time: '10:14:22',
        severity: 'critical',
        source: 'PAV-D1 · BESS 电池架 04',
        message: '已达到削峰放电阈值，冷却回路 B 已提升至 85% 功率。'
      },
      {
        id: 'alt-102',
        time: '10:09:48',
        severity: 'warning',
        source: 'PAV-A1 · 洁净室东侧',
        message: '空间占用超过额定密度的 92%，新风风阀开度已增加 15%。'
      },
      {
        id: 'alt-103',
        time: '09:58:10',
        severity: 'info',
        source: '光伏阵列 · 西侧顶棚',
        message: '光伏发电功率超过 1.42 MW，已启用向 V2G 车队自动送电。'
      },
      {
        id: 'alt-104',
        time: '09:42:05',
        severity: 'warning',
        source: 'PAV-C2 · 废气排放',
        message: '过滤器压差持续上升，已安排在 36 小时后更换滤芯。'
      },
      {
        id: 'alt-105',
        time: '09:25:33',
        severity: 'info',
        source: '中央 BMS 调度器',
        message: '预冷优化在早间电价时段节省了 410 kWh。'
      }
    ]
  },

  'ai-compute': {
    id: 'ai-compute',
    title: 'Hyperion AI 算力集群遥测',
    subtitle: 'GPU 张量利用率、液冷 PUE、InfiniBand 网络吞吐量与训练任务调度',
    organizationTag: 'Hyperion AI · US-WEST-4 集群',
    updatedAt: '2026-11-27 10:15:00 UTC',
    kpis: [
      {
        id: 'kpi-gpu-util',
        label: '集群张量核心利用率',
        value: 91.8,
        unit: '%',
        decimals: 1,
        deltaPercent: 5.4,
        sparkline: [82.0, 84.5, 86.2, 88.9, 89.4, 90.3, 91.1, 91.8],
        accent: '#22d3ee'
      },
      {
        id: 'kpi-pue',
        label: '芯片直冷 PUE',
        value: 1.09,
        unit: 'ratio',
        decimals: 2,
        deltaPercent: -2.7,
        inverseTrend: true,
        sparkline: [1.14, 1.13, 1.12, 1.11, 1.11, 1.10, 1.09, 1.09],
        accent: '#34d399'
      },
      {
        id: 'kpi-rdma',
        label: 'RDMA 东西向吞吐量',
        value: 28.4,
        unit: 'Tbps',
        decimals: 1,
        deltaPercent: 8.9,
        sparkline: [21.5, 22.8, 24.1, 25.6, 26.2, 27.0, 27.9, 28.4],
        accent: '#818cf8'
      },
      {
        id: 'kpi-tokens',
        label: '推理服务速率',
        value: 642,
        unit: 'k tok/s',
        decimals: 0,
        deltaPercent: 11.2,
        sparkline: [510, 535, 560, 578, 595, 612, 628, 642],
        accent: '#f59e0b'
      }
    ],
    roseTitle: '按工作负载层级划分的显存分配',
    roseSubtitle: '4,096 张 H 系列加速卡分配至各活动计算队列',
    roseSectors: [
      {
        id: 'sec-pretrain',
        name: '基础模型预训练',
        value: 1840,
        unit: 'GPUs',
        color: '#22d3ee',
        description: '多节点 3D 并行稠密模型与 MoE 预训练任务'
      },
      {
        id: 'sec-rlhf',
        name: '后训练与强化学习',
        value: 920,
        unit: 'GPUs',
        color: '#818cf8',
        description: '推理轨迹生成与验证器奖励评分'
      },
      {
        id: 'sec-infer',
        name: '低延迟推理',
        value: 780,
        unit: 'GPUs',
        color: '#34d399',
        description: '分离式预填充与解码生产端点'
      },
      {
        id: 'sec-eval',
        name: '模拟评测与安全',
        value: 340,
        unit: 'GPUs',
        color: '#fbbf24',
        description: '持续基准回归测试与红队扫描'
      },
      {
        id: 'sec-warm',
        name: '热备故障切换节点',
        value: 216,
        unit: 'GPUs',
        color: '#38bdf8',
        description: '用于检查点迁移的零停机备用节点'
      }
    ],
    trend: {
      title: '集群功耗与 P99 首字延迟',
      subtitle: '主轴：机架歧管功率（MW）· 次轴：P99 首字延迟（毫秒）',
      primaryLabel: '集群功率',
      primaryUnit: 'MW',
      secondaryLabel: 'P99 首字延迟',
      secondaryUnit: 'ms',
      warningThreshold: 14.2,
      points: [
        { timestamp: '00:00', primary: 11.8, secondary: 142 },
        { timestamp: '03:00', primary: 12.1, secondary: 136 },
        { timestamp: '06:00', primary: 12.9, secondary: 158 },
        { timestamp: '09:00', primary: 14.5, secondary: 214 },
        { timestamp: '12:00', primary: 14.8, secondary: 228 },
        { timestamp: '15:00', primary: 14.1, secondary: 192 },
        { timestamp: '18:00', primary: 13.7, secondary: 176 },
        { timestamp: '21:00', primary: 12.6, secondary: 149 }
      ]
    },
    spatialTitle: 'SuperPod 液冷机架拓扑',
    spatialSubtitle: '查看各 Pod 的 NVLink 饱和度、冷却液进出口温差与 ECC 健康状态',
    spatialColumns: 4,
    spatialCells: [
      {
        id: 'pod-01',
        code: 'POD-01',
        name: 'Frontier MoE 主干 A',
        zone: '阿尔法机房',
        utilization: 97.2,
        loadValue: 2.15,
        loadUnit: 'MW',
        capacityLabel: '512 / 512 张 GPU',
        subMetrics: [
          { label: '冷却液出口温度', value: '41.8 °C', status: 'critical' },
          { label: 'NVLink 带宽', value: '864 GB/s', status: 'optimal' },
          { label: 'SRAM ECC', value: '0 次不可纠正错误', status: 'optimal' }
        ]
      },
      {
        id: 'pod-02',
        code: 'POD-02',
        name: 'Frontier MoE 主干 B',
        zone: '阿尔法机房',
        utilization: 95.8,
        loadValue: 2.08,
        loadUnit: 'MW',
        capacityLabel: '512 / 512 张 GPU',
        subMetrics: [
          { label: '冷却液出口温度', value: '39.6 °C', status: 'elevated' },
          { label: 'NVLink 带宽', value: '851 GB/s', status: 'optimal' },
          { label: '迭代耗时抖动', value: '1.2%', status: 'optimal' }
        ]
      },
      {
        id: 'pod-03',
        code: 'POD-03',
        name: '多模态视觉 Pod',
        zone: '阿尔法机房',
        utilization: 88.4,
        loadValue: 1.84,
        loadUnit: 'MW',
        capacityLabel: '496 / 512 张 GPU',
        subMetrics: [
          { label: '冷却液出口温度', value: '36.9 °C', status: 'optimal' },
          { label: '存储 IOPS', value: '4.8M', status: 'optimal' },
          { label: '检查点保存耗时', value: '4.3 s', status: 'optimal' }
        ]
      },
      {
        id: 'pod-04',
        code: 'POD-04',
        name: '强化学习轨迹生成 Actor 池',
        zone: '贝塔机房',
        utilization: 84.0,
        loadValue: 1.72,
        loadUnit: 'MW',
        capacityLabel: '448 / 512 张 GPU',
        subMetrics: [
          { label: 'KV 缓存命中率', value: '87.4%', status: 'optimal' },
          { label: '策略同步耗时', value: '380 ms', status: 'optimal' },
          { label: '冷却液出口温度', value: '35.8 °C', status: 'optimal' }
        ]
      },
      {
        id: 'pod-05',
        code: 'POD-05',
        name: '实时预填充集群',
        zone: '贝塔机房',
        utilization: 91.5,
        loadValue: 1.92,
        loadUnit: 'MW',
        capacityLabel: '512 / 512 张 GPU',
        subMetrics: [
          { label: 'P99 预填充延迟', value: '184 ms', status: 'elevated' },
          { label: '队列深度', value: '19 个请求', status: 'elevated' },
          { label: 'RDMA 丢包率', value: '0.000%', status: 'optimal' }
        ]
      },
      {
        id: 'pod-06',
        code: 'POD-06',
        name: '高批量解码池',
        zone: '贝塔机房',
        utilization: 79.2,
        loadValue: 1.56,
        loadUnit: 'MW',
        capacityLabel: '440 / 512 张 GPU',
        subMetrics: [
          { label: '令牌间隔', value: '11.4 ms', status: 'optimal' },
          { label: '推测解码准确率', value: '81.2%', status: 'optimal' },
          { label: '冷却液出口温度', value: '34.5 °C', status: 'optimal' }
        ]
      },
      {
        id: 'pod-07',
        code: 'POD-07',
        name: '并行 Lustre NVMe 存储层',
        zone: '伽马机房',
        utilization: 72.6,
        loadValue: 0.98,
        loadUnit: 'MW',
        capacityLabel: '38.4 / 52.0 PB',
        subMetrics: [
          { label: '读取带宽', value: '1.62 TB/s', status: 'optimal' },
          { label: '写入带宽', value: '890 GB/s', status: 'optimal' },
          { label: '最高磨损度', value: '6%', status: 'optimal' }
        ]
      },
      {
        id: 'pod-08',
        code: 'POD-08',
        name: '金丝雀与热备节点',
        zone: '伽马机房',
        utilization: 42.2,
        loadValue: 0.75,
        loadUnit: 'MW',
        capacityLabel: '216 / 512 张 GPU',
        subMetrics: [
          { label: '就绪备用卡', value: '296 张 GPU', status: 'optimal' },
          { label: '老化测试通过率', value: '100%', status: 'optimal' },
          { label: '冷却液出口温度', value: '30.2 °C', status: 'optimal' }
        ]
      }
    ],
    alertsTitle: '集群调度器与网络事件',
    alerts: [
      {
        id: 'ai-alt-1',
        time: '10:14:51',
        severity: 'critical',
        source: 'POD-01 · CDU 歧管 2',
        message: '密集 GEMM 测试期间冷却液出口温度达到 41.8 °C，主泵转速已提升至 92%。'
      },
      {
        id: 'ai-alt-2',
        time: '10:11:19',
        severity: 'warning',
        source: 'POD-05 · 预填充路由器',
        message: '检测到 128k 长上下文提示突增，已从 POD-08 自动扩容 32 张预热 GPU。'
      },
      {
        id: 'ai-alt-3',
        time: '10:04:02',
        severity: 'info',
        source: '检查点守护进程',
        message: '异步分布式检查点 #14,800 已在 4.18 秒内写入 NVMe 存储层。'
      },
      {
        id: 'ai-alt-4',
        time: '09:51:44',
        severity: 'info',
        source: 'InfiniBand 自适应路由',
        message: '拥塞控制已重新平衡主干叶节点 07，未发生数据包重传。'
      }
    ]
  },

  'supply-chain': {
    id: 'supply-chain',
    title: 'Meridian 全球跨境物流指挥中心',
    subtitle: '自动化港口泊位吞吐量、冷链集装箱遥测与海关清关效率',
    organizationTag: 'Meridian 货运 · 全球运营',
    updatedAt: '2026-11-27 10:15:00 UTC',
    kpis: [
      {
        id: 'kpi-teu',
        label: '24 小时自动化泊位吞吐量',
        value: 18450,
        unit: 'TEU',
        decimals: 0,
        deltaPercent: 7.3,
        sparkline: [16100, 16450, 16900, 17200, 17580, 17910, 18200, 18450],
        accent: '#22d3ee'
      },
      {
        id: 'kpi-customs',
        label: '海关清关中位耗时',
        value: 14.2,
        unit: 'min',
        decimals: 1,
        deltaPercent: -9.6,
        inverseTrend: true,
        sparkline: [17.8, 17.1, 16.5, 15.9, 15.4, 14.9, 14.5, 14.2],
        accent: '#34d399'
      },
      {
        id: 'kpi-otd',
        label: '多式联运准时服务达标率',
        value: 96.7,
        unit: '%',
        decimals: 1,
        deltaPercent: 2.1,
        sparkline: [94.1, 94.6, 95.0, 95.4, 95.8, 96.1, 96.4, 96.7],
        accent: '#818cf8'
      },
      {
        id: 'kpi-cold',
        label: '冷藏集装箱温控合规率',
        value: 99.92,
        unit: '%',
        decimals: 2,
        deltaPercent: 0.3,
        sparkline: [99.78, 99.81, 99.84, 99.86, 99.88, 99.9, 99.91, 99.92],
        accent: '#fbbf24'
      }
    ],
    roseTitle: '按运输通道划分的货运量构成',
    roseSubtitle: '当前货运量在多式联运贸易通道中的分布',
    roseSectors: [
      {
        id: 'sec-ocean',
        name: '超大型远洋快线',
        value: 6840,
        unit: 'TEU',
        color: '#22d3ee',
        description: '由自动化岸桥处理的跨洋干线船舶'
      },
      {
        id: 'sec-rail',
        name: '大陆铁路班列',
        value: 4620,
        unit: 'TEU',
        color: '#38bdf8',
        description: '电气化双层集装箱多式联运铁路接驳'
      },
      {
        id: 'sec-air',
        name: '优先航空包机',
        value: 2890,
        unit: 'TEU-eq',
        color: '#818cf8',
        description: '高价值半导体与生物制品航空货运'
      },
      {
        id: 'sec-reefer',
        name: '冷链生鲜与生物制品',
        value: 2350,
        unit: 'TEU',
        color: '#34d399',
        description: '由 IoT 监测、温度维持在 -25 °C 至 +4 °C 的药品集装箱'
      },
      {
        id: 'sec-drayage',
        name: '零排放电动短驳',
        value: 1750,
        unit: 'TEU',
        color: '#f59e0b',
        description: '区域自动驾驶与氢燃料电池配送车队'
      }
    ],
    trend: {
      title: '每小时船舶岸桥作业量与闸口停留时间',
      subtitle: '主轴：自动化岸桥作业量（TEU/h）· 次轴：闸口周转时间（分钟）',
      primaryLabel: '岸桥作业量',
      primaryUnit: 'TEU/h',
      secondaryLabel: '闸口停留时间',
      secondaryUnit: 'min',
      warningThreshold: 920,
      points: [
        { timestamp: '00:00', primary: 640, secondary: 18 },
        { timestamp: '03:00', primary: 610, secondary: 16 },
        { timestamp: '06:00', primary: 750, secondary: 21 },
        { timestamp: '09:00', primary: 890, secondary: 26 },
        { timestamp: '12:00', primary: 955, secondary: 29 },
        { timestamp: '15:00', primary: 910, secondary: 24 },
        { timestamp: '18:00', primary: 845, secondary: 20 },
        { timestamp: '21:00', primary: 720, secondary: 17 }
      ]
    },
    spatialTitle: '保税履约与码头堆场矩阵',
    spatialSubtitle: '点击任一码头区域查看堆场密度、岸桥节奏与冷藏集装箱遥测',
    spatialColumns: 4,
    spatialCells: [
      {
        id: 'yard-q1',
        code: 'QUAY-01',
        name: '深水大型船舶泊位 1',
        zone: '海港码头',
        utilization: 93.5,
        loadValue: 268,
        loadUnit: 'mv/h',
        capacityLabel: '24,000 TEU 船舶',
        subMetrics: [
          { label: '岸桥', value: '8 / 8 台运行中', status: 'elevated' },
          { label: '阵风速度', value: '11.2 kn', status: 'optimal' },
          { label: '岸电功率', value: '6.4 MW', status: 'optimal' }
        ]
      },
      {
        id: 'yard-q2',
        code: 'QUAY-02',
        name: '支线船与滚装船码头',
        zone: '海港码头',
        utilization: 78.4,
        loadValue: 174,
        loadUnit: 'mv/h',
        capacityLabel: '3 艘船舶已靠泊',
        subMetrics: [
          { label: '岸桥', value: '5 / 6 台运行中', status: 'optimal' },
          { label: '泊位空闲时间', value: '45 min', status: 'optimal' },
          { label: 'AGV 调度', value: '34 台', status: 'optimal' }
        ]
      },
      {
        id: 'yard-r1',
        code: 'REEF-01',
        name: '药品冷链仓库',
        zone: '保税区',
        utilization: 87.9,
        loadValue: 1120,
        loadUnit: 'plugs',
        capacityLabel: '1,120 / 1,274 个插口',
        subMetrics: [
          { label: '温度偏差', value: '±0.12 °C', status: 'optimal' },
          { label: '备用发电机', value: '已就绪', status: 'optimal' },
          { label: '舱门密封状态', value: '100% 已锁定', status: 'optimal' }
        ]
      },
      {
        id: 'yard-asrs',
        code: 'ASRS-04',
        name: '高架穿梭车仓库',
        zone: '保税区',
        utilization: 81.2,
        loadValue: 4300,
        loadUnit: 'pallets/h',
        capacityLabel: '64,960 / 80,000 个货位',
        subMetrics: [
          { label: '穿梭车队', value: '118 / 120', status: 'optimal' },
          { label: '拣选准确率', value: '99.994%', status: 'optimal' },
          { label: '订单截单时间', value: '按计划进行', status: 'optimal' }
        ]
      },
      {
        id: 'yard-rail',
        code: 'RAIL-02',
        name: '多式联运铁路龙门吊侧线',
        zone: '内陆联运区',
        utilization: 89.6,
        loadValue: 195,
        loadUnit: 'TEU/h',
        capacityLabel: '6 / 6 条轨道已占用',
        subMetrics: [
          { label: '下次发车', value: '18 min', status: 'elevated' },
          { label: '轨道式龙门吊利用率', value: '89.6%', status: 'elevated' },
          { label: '舱单 EDI', value: '已验证', status: 'optimal' }
        ]
      },
      {
        id: 'yard-air',
        code: 'AIR-ULD',
        name: '航空货运 ULD 快速越库中心',
        zone: '空侧枢纽',
        utilization: 69.5,
        loadValue: 310,
        loadUnit: 'ULD/h',
        capacityLabel: '194 / 280 个位置',
        subMetrics: [
          { label: 'X 光安检', value: '3.8 min', status: 'optimal' },
          { label: '停机坪拖车', value: '22 台运行中', status: 'optimal' },
          { label: 'SLA 缓冲时间', value: '+52 min', status: 'optimal' }
        ]
      },
      {
        id: 'yard-cust',
        code: 'GATE-AI',
        name: '智能 OCR 海关通道',
        zone: '陆侧闸口',
        utilization: 62.0,
        loadValue: 412,
        loadUnit: 'trucks/h',
        capacityLabel: '16 / 16 条电子通道已开放',
        subMetrics: [
          { label: '自动放行率', value: '94.8%', status: 'optimal' },
          { label: 'OCR 识别置信度', value: '99.7%', status: 'optimal' },
          { label: '人工查验率', value: '5.2%', status: 'optimal' }
        ]
      },
      {
        id: 'yard-ev',
        code: 'FLEET-H2',
        name: '氢能与兆瓦级充电站',
        zone: '陆侧闸口',
        utilization: 54.0,
        loadValue: 54,
        loadUnit: 'tractors',
        capacityLabel: '54 / 100 个车位已启用',
        subMetrics: [
          { label: '兆瓦级充电桩', value: '峰值 1.2 MW', status: 'optimal' },
          { label: '氢气压力', value: '700 bar', status: 'optimal' },
          { label: '车队就绪率', value: '92%', status: 'optimal' }
        ]
      }
    ],
    alertsTitle: '全球贸易通道与码头提醒',
    alerts: [
      {
        id: 'sc-alt-1',
        time: '10:13:09',
        severity: 'warning',
        source: 'QUAY-01 · 泊位规划器',
        message: '42 号堆位出现集中卸货，已调度 2 台辅助 AGV 前往 03 号岸桥。'
      },
      {
        id: 'sc-alt-2',
        time: '10:06:45',
        severity: 'info',
        source: 'GATE-AI · 海关 EDI',
        message: '抵港前电子舱单已自动放行 380 个集装箱，无需人工拦截。'
      },
      {
        id: 'sc-alt-3',
        time: '09:54:18',
        severity: 'critical',
        source: 'RAIL-02 · 侧线 4',
        message: 'EU-408 班列将在 18 分钟后发车，已启用优先龙门吊锁定。'
      },
      {
        id: 'sc-alt-4',
        time: '09:39:00',
        severity: 'info',
        source: 'REEF-01 · 冷藏库',
        message: '自动温控审计确认全部 1,120 个生物制品冷藏箱温差均在 ±0.2 °C 范围内。'
      }
    ]
  }
}


const industry = {
  'smart-campus': ['电网接入', '光伏阵列', '电池储能', '建筑负载'],
  'ai-compute': ['令牌网关', 'KV 缓存', 'GPU 池', '令牌输出'],
  'supply-chain': ['港口接入', '冷藏仓储', '铁路转运', '配送'],
  finance: ['订单接入', '风险引擎', '交易撮合', '交易台账'],
  'agent-eval': ['测试队列', '智能体执行器', '评审池', '评分存储'],
  'revenue-example': ['收入接入', '销售管道', '订单预订', '收入台账']
} satisfies Record<ScenarioId, string[]>

export function demoCharts(id: ScenarioId): NonNullable<DashboardDataset['advanced']> {
  const [a,b,c,d] = industry[id] as [string,string,string,string]
  const offset = Object.keys(industry).indexOf(id)
  const flows = [{from:a,to:b,weight:28},{from:a,to:c,weight:58},{from:b,to:d,weight:28},{from:c,to:d,weight:58}]
  return {
    flows, edges:flows,
    nodes:[a,b,c,d].map((id,i)=>({id,health:i===2?76+offset:99-i})),
    spans:[a,b,c,d,'队列等待','扇出工作进程','提交'].map((name,i)=>({name,start:[0,4,24,117,13,28,142][i]!+offset,duration:[165,27,94,28,12,85,14][i]!+offset*3,depth:[0,1,1,1,2,2,2][i]!})),
    dimensions:['准确率','速度','稳定性','效率','覆盖度','安全性'],
    series:['阿特拉斯','烬火','子午线','云雀','石英'].slice(0,id==='agent-eval'?5:3).map((name,i)=>({name,color:['#22d3ee','#f59e0b','#a78bfa','#34d399','#fb7185'][i]!,values:Array.from({length:6},(_,j)=>62+(i*13+j*19+offset*7)%38)})),
    distributions:[b,c,d].map((name,i)=>({name,samples:Array.from({length:96},(_,j)=>3+(j*17%31)*.7+i*18+offset+(j%13===0?35+i*8:0))})),
    gauges:[a,b,c].map((name,i)=>({name,value:[99.98,97.2,96.5][i]!,threshold:[99.95,95,99][i]!}))
  }
}
function specialty(id: 'finance' | 'agent-eval', title: string, subtitle: string, labels: string[], units: string[]): DashboardDataset {
  const stages = industry[id]
  const values = id==='finance' ? [18420,1.82,99.98,32] : [1280,93.4,87.2,4.6]
  return {
    id,title,subtitle,organizationTag:id==='finance'?'Meridian · 市场风控':'Atlas · 基准评测实验室',updatedAt:'2026-04-01 10:15:00 UTC',
    kpis:labels.map((label,i)=>({id:`metric-${i}`,label,unit:units[i]!,value:values[i]!,decimals:i===0?0:2,deltaPercent:[4.2,-2.1,1.4,3.3][i]!,sparkline:Array.from({length:20},(_,j)=>values[i]!*(.88+(j*17%19)/130))})),
    roseTitle:'工作负载构成',roseSubtitle:'模拟工作负载分布',
    roseSectors:stages.map((name,i)=>({id:`slice-${i}`,name,value:30+i*11,unit:'%',color:['#22d3ee','#a78bfa','#34d399','#f59e0b'][i]!})),
    trend:{title:'工作负载与波动',subtitle:'最近一小时',primaryLabel:labels[0]!,primaryUnit:units[0]!,secondaryLabel:labels[1]!,secondaryUnit:units[1]!,warningThreshold:values[1]!*1.25,points:Array.from({length:16},(_,i)=>({timestamp:`10:${String(i*3).padStart(2,'0')}`,primary:values[0]!*(.91+i/140),secondary:values[1]!*(.88+(i*11%15)/100)}))},
    spatialTitle:'处理通道',spatialSubtitle:'模拟容量模型',spatialColumns:2,
    spatialCells:stages.map((name,i)=>({id:`lane-${i}`,code:`L-0${i+1}`,name,zone:'模拟环境',utilization:73+i*7,loadValue:values[0]!/(i+1),loadUnit:units[0]!,capacityLabel:'标称容量',subMetrics:[{label:labels[1]!,value:`${values[1]} ${units[1]}`}]})),
    alertsTitle:'运行日志',alerts:[{id:'demo-alert',time:'10:12:03',severity:'warning',source:stages[2]!,message:id==='finance'?'撮合尾部延迟超出模拟预算。':'评审意见不一致，已触发第二轮评分。'}]
  }
}
function seededRevenueObservations(): Array<{ date: string; value: number }> {
  const today = new Date()
  const firstMonth = Math.floor(today.getUTCMonth() / 3) * 3
  const start = Date.UTC(today.getUTCFullYear(), firstMonth, 1)
  const end = Date.UTC(today.getUTCFullYear(), firstMonth + 3, 0)
  const dayCount = Math.round((end - start) / (24 * 60 * 60 * 1000)) + 1
  const dateAt = (offset: number) => new Date(start + offset * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  const todayDate = today.toISOString().slice(0, 10)
  const observations = [{ date: dateAt(0), value: 0 }]
  const firstCheckpoint = dateAt(Math.floor((dayCount - 1) / 3))
  const secondCheckpoint = dateAt(Math.floor((dayCount - 1) * 2 / 3))
  if (firstCheckpoint > observations[0]!.date && firstCheckpoint < todayDate) observations.push({ date: firstCheckpoint, value: 280000 })
  if (secondCheckpoint > observations.at(-1)!.date && secondCheckpoint < todayDate) observations.push({ date: secondCheckpoint, value: 640000 })
  if (todayDate > observations.at(-1)!.date) observations.push({ date: todayDate, value: 720000 })
  else observations[0] = { date: todayDate, value: 720000 }
  return observations
}

function seededCostObservations(): Array<{ date: string; value: number }> {
  const today = new Date()
  const monthStart = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1)
  const todayDate = today.toISOString().slice(0, 10)
  const firstDate = new Date(monthStart).toISOString().slice(0, 10)
  if (firstDate === todayDate) return [{ date: todayDate, value: 12.4 }]
  return [
    { date: firstDate, value: 15.8 },
    { date: todayDate, value: 12.4 }
  ]
}

function seededAverageOrderObservations(values: [number, number, number, number]): Array<{ date: string; value: number }> {
  const today = new Date()
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  const day = 24 * 60 * 60 * 1000
  return [0, 30, 60, 89].map((offset, index) => ({
    date: new Date(todayUtc - (89 - offset) * day).toISOString().slice(0, 10),
    value: values[index]!
  }))
}

function withAverageOrderMetric(dashboard: DashboardDataset, values: [number, number, number, number]): DashboardDataset {
  dashboard.kpis.push({
    id: `${dashboard.id}-average-order-amount`,
    label: '平均订单金额',
    value: values[3],
    unit: '$ / 单',
    decimals: 2,
    deltaPercent: 3.1,
    sparkline: values,
    observations: seededAverageOrderObservations(values)
  })
  return dashboard
}

const revenueObservations = seededRevenueObservations()
const revenueOrdersByValue = new Map<number, number>([
  [0, 0],
  [280000, 3050],
  [640000, 7000],
  [720000, 8000]
])
const revenueOrderObservations = revenueObservations.map(({ date, value }) => ({
  date,
  value: revenueOrdersByValue.get(value) ?? null
}))
const revenueVisitorObservations = revenueObservations.map(({ date }, index) => ({
  date,
  value: revenueObservations.length > 1 ? Math.round(index * 100000 / (revenueObservations.length - 1)) : 100000
}))

export const SCENARIO_PRESETS: Record<ScenarioId, DashboardDataset> = {
  ...BASE,
  finance:withAverageOrderMetric(specialty('finance','Meridian 市场风控驾驶舱','订单流、撮合延迟与风险防护',['订单速率','撮合延迟','风险覆盖率','熔断余量'],['orders/s','ms','%','%']),[2480,2610,2535,2740]),
  'agent-eval':specialty('agent-eval','Atlas 多智能体评测','从六个基准维度比较模拟智能体',['已评测任务数','通过率','评审一致率','单次运行成本'],['tasks','%','%','credits']),
  'revenue-example': {
    ...specialty('finance','Northstar 收入与成本目标','收入增长与每单成本样例',['季度收入','平均订单金额','转化率','现金跑道'],['$','$','%','个月']),
    id: 'revenue-example',
    organizationTag: 'Northstar · 收入运营',
    kpis: [{
      id: 'metric-revenue', label: '季度收入', value: 720000, unit: '$', aggregation: 'sum', decimals: 0,
      deltaPercent: 18.4, sparkline: [0, 65000, 132000, 280000, 368000, 455000, 640000, 720000],
      accent: '#34d399', cumulative: true,
      detailContext: '演示数据（非真实财务数据）。累计口径：周期收入按区间内最新累计值减去区间前最近有效值计算；没有基线时按 0 计算。',
      observations: revenueObservations
    }, {
      id: 'metric-orders', label: '季度订单', value: 8000, unit: '单', aggregation: 'count', decimals: 0,
      deltaPercent: 12.6, sparkline: [0, 720, 1500, 3050, 4100, 5200, 7000, 8000],
      accent: '#22d3ee', cumulative: true, observations: revenueOrderObservations
    }, {
      id: 'metric-visitors', label: '季度访客', value: 100000, unit: '人', aggregation: 'count', decimals: 0,
      deltaPercent: 9.8, sparkline: revenueVisitorObservations.map(({ value }) => value),
      accent: '#38bdf8', cumulative: true, observations: revenueVisitorObservations
    }, {
      id: 'metric-cost-per-order', label: '每单成本', value: 12.4, unit: '$ / 单', aggregation: 'average', decimals: 2,
      deltaPercent: -4.2, sparkline: [16.2, 15.8, 15.1, 14.7, 14.1, 13.5, 12.9, 12.4],
      accent: '#f59e0b', observations: seededCostObservations()
    }, {
      id: 'metric-average-order-amount', label: '平均订单金额', value: 96, unit: '$ / 单', aggregation: 'average', decimals: 2,
      deltaPercent: 3.1, sparkline: [82, 86, 89, 92, 94, 95, 96],
      accent: '#818cf8', observations: seededAverageOrderObservations([82, 86, 90, 96])
    }],
    trend: {
      title: '季度收入与订单趋势',
      subtitle: '当前季度累计收入与订单量',
      primaryLabel: '季度收入',
      primaryUnit: '$',
      secondaryLabel: '季度订单',
      secondaryUnit: '单',
      warningThreshold: 700000,
      points: revenueObservations.map(({ date, value }) => ({
        timestamp: date,
        primary: value,
        secondary: revenueOrdersByValue.get(value) ?? 0
      }))
    }
  }
}
for (const id of Object.keys(SCENARIO_PRESETS) as ScenarioId[]) SCENARIO_PRESETS[id].advanced=demoCharts(id)

function defaultMetricThresholds(kpis: DashboardDataset['kpis']): NonNullable<DashboardDataset['metricThresholds']> {
  return kpis.map((metric, index) => {
    if (index === 3) {
      return {
        metricId: metric.id, type: 'missing-data', direction: 'above', warning: 0, critical: 0,
        warningAfterMissing: 1, criticalAfterMissing: 3
      }
    }
    if (index === 1) {
      return {
        metricId: metric.id,
        type: 'percentage-change',
        direction: metric.deltaPercent < 0 ? 'below' : 'above',
        warning: Math.abs(metric.deltaPercent) + 4,
        critical: Math.abs(metric.deltaPercent) + 12,
        warningAfterMissing: 1,
        criticalAfterMissing: 3
      }
    }
    const direction = metric.inverseTrend ? 'below' : 'above'
    const value = metric.value ?? 0
    return {
      metricId: metric.id,
      type: 'numeric',
      direction,
      warning: Number((value * (direction === 'above' ? 1.02 : 0.98)).toFixed(metric.decimals ?? 0)),
      critical: Number((value * (direction === 'above' ? 1.12 : 0.88)).toFixed(metric.decimals ?? 0)),
      warningAfterMissing: 1,
      criticalAfterMissing: 3
    }
  })
}

for (const preset of Object.values(SCENARIO_PRESETS)) {
  preset.metricThresholds = defaultMetricThresholds(preset.kpis)
}
SCENARIO_PRESETS['smart-campus'].metricThresholds![0] = {
  metricId: 'kpi-occupancy', type: 'numeric', direction: 'above', warning: 85, critical: 95,
  warningAfterMissing: 1, criticalAfterMissing: 3
}
SCENARIO_PRESETS['smart-campus'].annotations = [{
  id: 'demo-battery-drill',
  timestamp: '2026-11-27T10:12:00.000Z',
  author: '电网运维',
  text: '电池孤岛运行演练已完成，备用电源调度验证通过。',
  color: '#34d399',
  metricId: '',
  chartId: 'trend'
}]

export function cloneScenarioDataset(id: ScenarioId): DashboardDataset {
  return JSON.parse(JSON.stringify(SCENARIO_PRESETS[id])) as DashboardDataset
}
