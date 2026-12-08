import type { DashboardDataset, ScenarioId } from '../types/dashboard'

const BASE: Record<Exclude<ScenarioId, "finance" | "agent-eval" | "revenue-example">, DashboardDataset> = {
  'smart-campus': {
    id: 'smart-campus',
    title: 'Aurora Eco-Park Spatial & Energy Cockpit',
    subtitle: 'Real-time spatial occupancy, microgrid load dispatch, and HVAC carbon efficiency telemetry',
    organizationTag: 'AURORA ECO-PARK · GRID OPS',
    updatedAt: '2026-11-27 10:15:00 UTC',
    kpis: [
      {
        id: 'kpi-occupancy',
        label: 'Active Spatial Utilization',
        value: 84.6,
        unit: '%',
        decimals: 1,
        deltaPercent: 4.2,
        sparkline: [76.4, 78.1, 79.5, 81.0, 80.2, 82.8, 83.9, 84.6],
        accent: '#22d3ee'
      },
      {
        id: 'kpi-power',
        label: 'Net Microgrid Demand',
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
        label: 'PV Rooftop Yield Ratio',
        value: 41.8,
        unit: '%',
        decimals: 1,
        deltaPercent: 6.5,
        sparkline: [31.2, 33.0, 35.4, 36.8, 38.9, 40.1, 41.0, 41.8],
        accent: '#fbbf24'
      },
      {
        id: 'kpi-sla',
        label: 'Facility Work-Order SLA',
        value: 98.4,
        unit: '%',
        decimals: 1,
        deltaPercent: 1.4,
        sparkline: [95.8, 96.2, 96.9, 97.1, 97.5, 97.9, 98.1, 98.4],
        accent: '#818cf8'
      }
    ],
    roseTitle: 'Spatial Allocation by Functional Zone',
    roseSubtitle: 'Nightingale polar distribution across 168,000 m² gross floor area',
    roseSectors: [
      {
        id: 'sec-rd',
        name: 'R&D Clean Labs',
        value: 54200,
        unit: 'm²',
        color: '#22d3ee',
        description: 'Precision prototyping & robotics validation bays'
      },
      {
        id: 'sec-collab',
        name: 'Agile Studios',
        value: 41800,
        unit: 'm²',
        color: '#38bdf8',
        description: 'Modular hot-desking & acoustic collaboration pods'
      },
      {
        id: 'sec-hub',
        name: 'Atrium & Auditorium',
        value: 28600,
        unit: 'm²',
        color: '#818cf8',
        description: 'Conference halls, town-hall amphitheater & lounges'
      },
      {
        id: 'sec-energy',
        name: 'Thermal & Storage Plant',
        value: 23400,
        unit: 'm²',
        color: '#34d399',
        description: 'Battery storage vaults, heat pumps & greywater recycling'
      },
      {
        id: 'sec-logistics',
        name: 'Automated Dock & Transit',
        value: 20000,
        unit: 'm²',
        color: '#f59e0b',
        description: 'AGV staging corridors & EV charging superhubs'
      }
    ],
    trend: {
      title: '24H Dual-Axis Microgrid Load & Dispatch Orders',
      subtitle: 'Primary: HVAC + Facility Load (kW) · Secondary: Automated Maintenance Dispatches',
      primaryLabel: 'Grid Load',
      primaryUnit: 'kW',
      secondaryLabel: 'Dispatches',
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
    spatialTitle: 'Campus Pavilion Spatial Heatmap Matrix',
    spatialSubtitle: 'Click any block to inspect sub-meter environmental & occupancy telemetry',
    spatialColumns: 4,
    spatialCells: [
      {
        id: 'blk-a1',
        code: 'PAV-A1',
        name: 'Photonics Lab North',
        zone: 'North Ring',
        utilization: 92.4,
        loadValue: 610,
        loadUnit: 'kW',
        capacityLabel: '442 / 478 seats',
        subMetrics: [
          { label: 'Indoor CO₂', value: '612 ppm', status: 'elevated' },
          { label: 'Chiller COP', value: '5.42', status: 'optimal' },
          { label: 'Cleanroom ΔP', value: '+18.5 Pa', status: 'optimal' }
        ]
      },
      {
        id: 'blk-a2',
        code: 'PAV-A2',
        name: 'Autonomous Robotics Bay',
        zone: 'North Ring',
        utilization: 86.0,
        loadValue: 540,
        loadUnit: 'kW',
        capacityLabel: '310 / 360 seats',
        subMetrics: [
          { label: 'Indoor CO₂', value: '535 ppm', status: 'optimal' },
          { label: 'Harmonic THD', value: '2.1%', status: 'optimal' },
          { label: 'Active AGVs', value: '28 units', status: 'optimal' }
        ]
      },
      {
        id: 'blk-b1',
        code: 'PAV-B1',
        name: 'Cloud Architecture Tower',
        zone: 'Central Core',
        utilization: 79.5,
        loadValue: 485,
        loadUnit: 'kW',
        capacityLabel: '636 / 800 seats',
        subMetrics: [
          { label: 'Indoor CO₂', value: '490 ppm', status: 'optimal' },
          { label: 'Daylight Harvest', value: '68%', status: 'optimal' },
          { label: 'Smart Desks', value: '636 active', status: 'optimal' }
        ]
      },
      {
        id: 'blk-b2',
        code: 'PAV-B2',
        name: 'Design Synthesis Studio',
        zone: 'Central Core',
        utilization: 73.2,
        loadValue: 320,
        loadUnit: 'kW',
        capacityLabel: '293 / 400 seats',
        subMetrics: [
          { label: 'Indoor CO₂', value: '468 ppm', status: 'optimal' },
          { label: 'Acoustic Avg', value: '44 dBA', status: 'optimal' },
          { label: 'Pod Bookings', value: '19 / 24', status: 'optimal' }
        ]
      },
      {
        id: 'blk-c1',
        code: 'PAV-C1',
        name: 'Executive Summit Forum',
        zone: 'West Terrace',
        utilization: 64.8,
        loadValue: 295,
        loadUnit: 'kW',
        capacityLabel: '389 / 600 seats',
        subMetrics: [
          { label: 'AV Matrix Sync', value: '99.98%', status: 'optimal' },
          { label: 'Fresh Air Flow', value: '42 m³/h·p', status: 'optimal' },
          { label: 'Stage Lighting', value: 'Scene Eco', status: 'optimal' }
        ]
      },
      {
        id: 'blk-c2',
        code: 'PAV-C2',
        name: 'Bio-Materials Conservatory',
        zone: 'West Terrace',
        utilization: 88.7,
        loadValue: 465,
        loadUnit: 'kW',
        capacityLabel: '213 / 240 seats',
        subMetrics: [
          { label: 'Humidity Lock', value: '48.0% RH', status: 'optimal' },
          { label: 'Fume Hood Flow', value: '0.52 m/s', status: 'elevated' },
          { label: 'Cold Storage', value: '-79.8 °C', status: 'optimal' }
        ]
      },
      {
        id: 'blk-d1',
        code: 'PAV-D1',
        name: 'BESS Microgrid Substation',
        zone: 'South Utility',
        utilization: 94.1,
        loadValue: 420,
        loadUnit: 'kW',
        capacityLabel: '18.8 / 20.0 MWh',
        subMetrics: [
          { label: 'Cell Temp Max', value: '33.4 °C', status: 'critical' },
          { label: 'State of Charge', value: '94.1%', status: 'elevated' },
          { label: 'Grid Frequency', value: '50.01 Hz', status: 'optimal' }
        ]
      },
      {
        id: 'blk-d2',
        code: 'PAV-D2',
        name: 'EV V2G Mobility Hub',
        zone: 'South Utility',
        utilization: 58.3,
        loadValue: 285,
        loadUnit: 'kW',
        capacityLabel: '70 / 120 stalls',
        subMetrics: [
          { label: 'V2G Export', value: '145 kW', status: 'optimal' },
          { label: 'Fast Chargers', value: '18 / 24', status: 'optimal' },
          { label: 'Queue Wait', value: '0 min', status: 'optimal' }
        ]
      }
    ],
    alertsTitle: 'Live Telemetry Event Stream',
    alerts: [
      {
        id: 'alt-101',
        time: '10:14:22',
        severity: 'critical',
        source: 'PAV-D1 · BESS Rack 04',
        message: 'Peak shaving discharge threshold reached; cooling loop B boosted to 85%.'
      },
      {
        id: 'alt-102',
        time: '10:09:48',
        severity: 'warning',
        source: 'PAV-A1 · Cleanroom East',
        message: 'Occupancy exceeded 92% nominal density; fresh-air damper widened +15%.'
      },
      {
        id: 'alt-103',
        time: '09:58:10',
        severity: 'info',
        source: 'PV Array · Canopy West',
        message: 'Solar generation surpassed 1.42 MW; autonomous export to V2G fleet enabled.'
      },
      {
        id: 'alt-104',
        time: '09:42:05',
        severity: 'warning',
        source: 'PAV-C2 · Fume Exhaust',
        message: 'Differential filter pressure trending upward; scheduled cartridge swap in 36h.'
      },
      {
        id: 'alt-105',
        time: '09:25:33',
        severity: 'info',
        source: 'Central BMS Scheduler',
        message: 'Pre-cooling optimization saved 410 kWh during morning tariff window.'
      }
    ]
  },

  'ai-compute': {
    id: 'ai-compute',
    title: 'Hyperion AI Compute Fabric Telemetry',
    subtitle: 'GPU tensor utilization, liquid-cooling PUE, InfiniBand fabric throughput & training job scheduler',
    organizationTag: 'HYPERION AI · CLUSTER US-WEST-4',
    updatedAt: '2026-11-27 10:15:00 UTC',
    kpis: [
      {
        id: 'kpi-gpu-util',
        label: 'Fleet Tensor Core Duty',
        value: 91.8,
        unit: '%',
        decimals: 1,
        deltaPercent: 5.4,
        sparkline: [82.0, 84.5, 86.2, 88.9, 89.4, 90.3, 91.1, 91.8],
        accent: '#22d3ee'
      },
      {
        id: 'kpi-pue',
        label: 'Direct-to-Chip Liquid PUE',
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
        label: 'RDMA East-West Throughput',
        value: 28.4,
        unit: 'Tbps',
        decimals: 1,
        deltaPercent: 8.9,
        sparkline: [21.5, 22.8, 24.1, 25.6, 26.2, 27.0, 27.9, 28.4],
        accent: '#818cf8'
      },
      {
        id: 'kpi-tokens',
        label: 'Inference Serving Rate',
        value: 642,
        unit: 'k tok/s',
        decimals: 0,
        deltaPercent: 11.2,
        sparkline: [510, 535, 560, 578, 595, 612, 628, 642],
        accent: '#f59e0b'
      }
    ],
    roseTitle: 'VRAM Pool Allocation by Workload Tier',
    roseSubtitle: '4,096 H-Series accelerators partitioned across active compute queues',
    roseSectors: [
      {
        id: 'sec-pretrain',
        name: 'Foundation Pre-Training',
        value: 1840,
        unit: 'GPUs',
        color: '#22d3ee',
        description: 'Multi-node 3D parallel dense & MoE pre-training runs'
      },
      {
        id: 'sec-rlhf',
        name: 'Post-Training & RL',
        value: 920,
        unit: 'GPUs',
        color: '#818cf8',
        description: 'Reasoning rollout generation & verifier reward scoring'
      },
      {
        id: 'sec-infer',
        name: 'Low-Latency Inference',
        value: 780,
        unit: 'GPUs',
        color: '#34d399',
        description: 'Disaggregated prefill/decode production endpoints'
      },
      {
        id: 'sec-eval',
        name: 'Synthetic Eval & Safety',
        value: 340,
        unit: 'GPUs',
        color: '#fbbf24',
        description: 'Continuous benchmark regression & red-team sweeps'
      },
      {
        id: 'sec-warm',
        name: 'Hot Failover Spare',
        value: 216,
        unit: 'GPUs',
        color: '#38bdf8',
        description: 'Zero-downtime checkpoint migration standby nodes'
      }
    ],
    trend: {
      title: 'Cluster Power Envelope vs P99 TTFT Latency',
      subtitle: 'Primary: Rack Manifold Power (MW) · Secondary: P99 Time-to-First-Token (ms)',
      primaryLabel: 'Cluster Power',
      primaryUnit: 'MW',
      secondaryLabel: 'P99 TTFT',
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
    spatialTitle: 'SuperPod Liquid-Cooled Rack Topology',
    spatialSubtitle: 'Inspect per-pod NVLink saturation, coolant inlet/outlet delta, and ECC health',
    spatialColumns: 4,
    spatialCells: [
      {
        id: 'pod-01',
        code: 'POD-01',
        name: 'Frontier MoE Spine A',
        zone: 'Hall Alpha',
        utilization: 97.2,
        loadValue: 2.15,
        loadUnit: 'MW',
        capacityLabel: '512 / 512 GPUs',
        subMetrics: [
          { label: 'Coolant Outlet', value: '41.8 °C', status: 'critical' },
          { label: 'NVLink BW', value: '864 GB/s', status: 'optimal' },
          { label: 'SRAM ECC', value: '0 uncorr', status: 'optimal' }
        ]
      },
      {
        id: 'pod-02',
        code: 'POD-02',
        name: 'Frontier MoE Spine B',
        zone: 'Hall Alpha',
        utilization: 95.8,
        loadValue: 2.08,
        loadUnit: 'MW',
        capacityLabel: '512 / 512 GPUs',
        subMetrics: [
          { label: 'Coolant Outlet', value: '39.6 °C', status: 'elevated' },
          { label: 'NVLink BW', value: '851 GB/s', status: 'optimal' },
          { label: 'Step Time Jitter', value: '1.2%', status: 'optimal' }
        ]
      },
      {
        id: 'pod-03',
        code: 'POD-03',
        name: 'Multimodal Vision Pod',
        zone: 'Hall Alpha',
        utilization: 88.4,
        loadValue: 1.84,
        loadUnit: 'MW',
        capacityLabel: '496 / 512 GPUs',
        subMetrics: [
          { label: 'Coolant Outlet', value: '36.9 °C', status: 'optimal' },
          { label: 'Storage IOPS', value: '4.8M', status: 'optimal' },
          { label: 'Ckpt Save Time', value: '4.3 s', status: 'optimal' }
        ]
      },
      {
        id: 'pod-04',
        code: 'POD-04',
        name: 'RL Rollout Actor Pool',
        zone: 'Hall Beta',
        utilization: 84.0,
        loadValue: 1.72,
        loadUnit: 'MW',
        capacityLabel: '448 / 512 GPUs',
        subMetrics: [
          { label: 'KV Cache Hit', value: '87.4%', status: 'optimal' },
          { label: 'Policy Sync', value: '380 ms', status: 'optimal' },
          { label: 'Coolant Outlet', value: '35.8 °C', status: 'optimal' }
        ]
      },
      {
        id: 'pod-05',
        code: 'POD-05',
        name: 'Realtime Prefill Cluster',
        zone: 'Hall Beta',
        utilization: 91.5,
        loadValue: 1.92,
        loadUnit: 'MW',
        capacityLabel: '512 / 512 GPUs',
        subMetrics: [
          { label: 'P99 Prefill', value: '184 ms', status: 'elevated' },
          { label: 'Queue Depth', value: '19 reqs', status: 'elevated' },
          { label: 'RDMA Drops', value: '0.000%', status: 'optimal' }
        ]
      },
      {
        id: 'pod-06',
        code: 'POD-06',
        name: 'High-Batch Decode Pool',
        zone: 'Hall Beta',
        utilization: 79.2,
        loadValue: 1.56,
        loadUnit: 'MW',
        capacityLabel: '440 / 512 GPUs',
        subMetrics: [
          { label: 'Inter-Token', value: '11.4 ms', status: 'optimal' },
          { label: 'Speculative Acc', value: '81.2%', status: 'optimal' },
          { label: 'Coolant Outlet', value: '34.5 °C', status: 'optimal' }
        ]
      },
      {
        id: 'pod-07',
        code: 'POD-07',
        name: 'Parallel Lustre NVMe Tier',
        zone: 'Hall Gamma',
        utilization: 72.6,
        loadValue: 0.98,
        loadUnit: 'MW',
        capacityLabel: '38.4 / 52.0 PB',
        subMetrics: [
          { label: 'Read BW', value: '1.62 TB/s', status: 'optimal' },
          { label: 'Write BW', value: '890 GB/s', status: 'optimal' },
          { label: 'Wear Level Max', value: '6%', status: 'optimal' }
        ]
      },
      {
        id: 'pod-08',
        code: 'POD-08',
        name: 'Canary & Hot Standby',
        zone: 'Hall Gamma',
        utilization: 42.2,
        loadValue: 0.75,
        loadUnit: 'MW',
        capacityLabel: '216 / 512 GPUs',
        subMetrics: [
          { label: 'Ready Spare', value: '296 GPUs', status: 'optimal' },
          { label: 'Burn-in Pass', value: '100%', status: 'optimal' },
          { label: 'Coolant Outlet', value: '30.2 °C', status: 'optimal' }
        ]
      }
    ],
    alertsTitle: 'Cluster Scheduler & Fabric Events',
    alerts: [
      {
        id: 'ai-alt-1',
        time: '10:14:51',
        severity: 'critical',
        source: 'POD-01 · CDU Manifold 2',
        message: 'Coolant outlet reached 41.8 °C under dense GEMM sweep; primary pump RPM raised to 92%.'
      },
      {
        id: 'ai-alt-2',
        time: '10:11:19',
        severity: 'warning',
        source: 'POD-05 · Prefill Router',
        message: 'Long-context 128k prompt burst detected; autoscaling 32 warm GPUs from POD-08.'
      },
      {
        id: 'ai-alt-3',
        time: '10:04:02',
        severity: 'info',
        source: 'Checkpoint Daemon',
        message: 'Async distributed checkpoint #14,800 committed to NVMe tier in 4.18 seconds.'
      },
      {
        id: 'ai-alt-4',
        time: '09:51:44',
        severity: 'info',
        source: 'InfiniBand Adaptive Routing',
        message: 'Congestion control rebalanced spine leaf 07 with zero packet retransmission.'
      }
    ]
  },

  'supply-chain': {
    id: 'supply-chain',
    title: 'Meridian Global Cross-Border Logistics Tower',
    subtitle: 'Automated port berth throughput, cold-chain container telemetry & customs clearance velocity',
    organizationTag: 'MERIDIAN FREIGHT · GLOBAL OPS',
    updatedAt: '2026-11-27 10:15:00 UTC',
    kpis: [
      {
        id: 'kpi-teu',
        label: '24H Automated Berth Throughput',
        value: 18450,
        unit: 'TEU',
        decimals: 0,
        deltaPercent: 7.3,
        sparkline: [16100, 16450, 16900, 17200, 17580, 17910, 18200, 18450],
        accent: '#22d3ee'
      },
      {
        id: 'kpi-customs',
        label: 'Median Customs Clearance',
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
        label: 'On-Time Multimodal SLA',
        value: 96.7,
        unit: '%',
        decimals: 1,
        deltaPercent: 2.1,
        sparkline: [94.1, 94.6, 95.0, 95.4, 95.8, 96.1, 96.4, 96.7],
        accent: '#818cf8'
      },
      {
        id: 'kpi-cold',
        label: 'Reefer Thermal Compliance',
        value: 99.92,
        unit: '%',
        decimals: 2,
        deltaPercent: 0.3,
        sparkline: [99.78, 99.81, 99.84, 99.86, 99.88, 99.9, 99.91, 99.92],
        accent: '#fbbf24'
      }
    ],
    roseTitle: 'Cargo Volume Mix by Corridor Mode',
    roseSubtitle: 'Active freight tonnage split across intermodal trade lanes',
    roseSectors: [
      {
        id: 'sec-ocean',
        name: 'Ultra-Large Ocean Express',
        value: 6840,
        unit: 'TEU',
        color: '#22d3ee',
        description: 'Automated gantry quay crane vessels on trans-oceanic trunk lines'
      },
      {
        id: 'sec-rail',
        name: 'Continental Block Rail',
        value: 4620,
        unit: 'TEU',
        color: '#38bdf8',
        description: 'Electrified double-stack intermodal rail shuttles'
      },
      {
        id: 'sec-air',
        name: 'Priority Air Charter',
        value: 2890,
        unit: 'TEU-eq',
        color: '#818cf8',
        description: 'High-value semiconductor & biologics air cargo belly/freighters'
      },
      {
        id: 'sec-reefer',
        name: 'Cold-Chain Bio & Fresh',
        value: 2350,
        unit: 'TEU',
        color: '#34d399',
        description: 'IoT-monitored -25 °C to +4 °C active pharmaceutical containers'
      },
      {
        id: 'sec-drayage',
        name: 'Zero-Emission e-Drayage',
        value: 1750,
        unit: 'TEU',
        color: '#f59e0b',
        description: 'Regional autonomous & hydrogen fuel-cell distribution fleets'
      }
    ],
    trend: {
      title: 'Hourly Vessel Crane Moves vs Gate Dwell Time',
      subtitle: 'Primary: Automated Crane Moves (TEU/h) · Secondary: Gate Turnaround (min)',
      primaryLabel: 'Crane Moves',
      primaryUnit: 'TEU/h',
      secondaryLabel: 'Gate Dwell',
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
    spatialTitle: 'Bonded Fulfilment & Terminal Yard Matrix',
    spatialSubtitle: 'Click any terminal sector to inspect stack density, crane cadence & reefer telemetry',
    spatialColumns: 4,
    spatialCells: [
      {
        id: 'yard-q1',
        code: 'QUAY-01',
        name: 'Deepwater Megaship Berth 1',
        zone: 'Marine Quay',
        utilization: 93.5,
        loadValue: 268,
        loadUnit: 'mv/h',
        capacityLabel: '24,000 TEU Vessel',
        subMetrics: [
          { label: 'STS Cranes', value: '8 / 8 active', status: 'elevated' },
          { label: 'Wind Gust', value: '11.2 kn', status: 'optimal' },
          { label: 'Shore Power', value: '6.4 MW', status: 'optimal' }
        ]
      },
      {
        id: 'yard-q2',
        code: 'QUAY-02',
        name: 'Feeder & Ro-Ro Terminal',
        zone: 'Marine Quay',
        utilization: 78.4,
        loadValue: 174,
        loadUnit: 'mv/h',
        capacityLabel: '3 Vessels Docked',
        subMetrics: [
          { label: 'STS Cranes', value: '5 / 6 active', status: 'optimal' },
          { label: 'Berth Slack', value: '45 min', status: 'optimal' },
          { label: 'AGV Dispatch', value: '34 units', status: 'optimal' }
        ]
      },
      {
        id: 'yard-r1',
        code: 'REEF-01',
        name: 'Pharma Cold-Chain Vault',
        zone: 'Bonded Zone',
        utilization: 87.9,
        loadValue: 1120,
        loadUnit: 'plugs',
        capacityLabel: '1,120 / 1,274 plugs',
        subMetrics: [
          { label: 'Temp Drift', value: '±0.12 °C', status: 'optimal' },
          { label: 'Backup Gen', value: 'Armed', status: 'optimal' },
          { label: 'Door Seals', value: '100% locked', status: 'optimal' }
        ]
      },
      {
        id: 'yard-asrs',
        code: 'ASRS-04',
        name: 'High-Bay Shuttle Warehouse',
        zone: 'Bonded Zone',
        utilization: 81.2,
        loadValue: 4300,
        loadUnit: 'pallets/h',
        capacityLabel: '64,960 / 80,000 bins',
        subMetrics: [
          { label: 'Shuttle Fleet', value: '118 / 120', status: 'optimal' },
          { label: 'Pick Accuracy', value: '99.994%', status: 'optimal' },
          { label: 'Order Cut-Off', value: 'On schedule', status: 'optimal' }
        ]
      },
      {
        id: 'yard-rail',
        code: 'RAIL-02',
        name: 'Intermodal Rail Gantry Siding',
        zone: 'Inland Link',
        utilization: 89.6,
        loadValue: 195,
        loadUnit: 'TEU/h',
        capacityLabel: '6 / 6 tracks occupied',
        subMetrics: [
          { label: 'Next Departure', value: '18 min', status: 'elevated' },
          { label: 'RMG Utilization', value: '89.6%', status: 'elevated' },
          { label: 'Manifest EDI', value: 'Verified', status: 'optimal' }
        ]
      },
      {
        id: 'yard-air',
        code: 'AIR-ULD',
        name: 'Express Air ULD Cross-Dock',
        zone: 'Airside Hub',
        utilization: 69.5,
        loadValue: 310,
        loadUnit: 'ULD/h',
        capacityLabel: '194 / 280 positions',
        subMetrics: [
          { label: 'X-Ray Screening', value: '3.8 min', status: 'optimal' },
          { label: 'Tarmac Dolly', value: '22 active', status: 'optimal' },
          { label: 'SLA Buffer', value: '+52 min', status: 'optimal' }
        ]
      },
      {
        id: 'yard-cust',
        code: 'GATE-AI',
        name: 'Smart OCR Customs Portal',
        zone: 'Landside Gate',
        utilization: 62.0,
        loadValue: 412,
        loadUnit: 'trucks/h',
        capacityLabel: '16 / 16 e-Lanes open',
        subMetrics: [
          { label: 'Auto-Release', value: '94.8%', status: 'optimal' },
          { label: 'OCR Confidence', value: '99.7%', status: 'optimal' },
          { label: 'Manual Inspect', value: '5.2%', status: 'optimal' }
        ]
      },
      {
        id: 'yard-ev',
        code: 'FLEET-H2',
        name: 'Hydrogen & Megawatt Depot',
        zone: 'Landside Gate',
        utilization: 54.0,
        loadValue: 54,
        loadUnit: 'tractors',
        capacityLabel: '54 / 100 bays active',
        subMetrics: [
          { label: 'MCS Chargers', value: '1.2 MW peak', status: 'optimal' },
          { label: 'H2 Pressure', value: '700 bar', status: 'optimal' },
          { label: 'Fleet Ready', value: '92%', status: 'optimal' }
        ]
      }
    ],
    alertsTitle: 'Global Trade Lane & Terminal Alerts',
    alerts: [
      {
        id: 'sc-alt-1',
        time: '10:13:09',
        severity: 'warning',
        source: 'QUAY-01 · Berth Planner',
        message: 'Stowage bay 42 dense discharge surge; 2 auxiliary AGVs routed to Quay Crane 03.'
      },
      {
        id: 'sc-alt-2',
        time: '10:06:45',
        severity: 'info',
        source: 'GATE-AI · Customs EDI',
        message: 'Pre-arrival electronic manifest cleared 380 containers with zero manual holds.'
      },
      {
        id: 'sc-alt-3',
        time: '09:54:18',
        severity: 'critical',
        source: 'RAIL-02 · Siding Track 4',
        message: 'Block train #EU-408 departure window in 18 min; priority gantry lock engaged.'
      },
      {
        id: 'sc-alt-4',
        time: '09:39:00',
        severity: 'info',
        source: 'REEF-01 · Cold Vault',
        message: 'Automated thermal audit verified all 1,120 biologics reefers within ±0.2 °C band.'
      }
    ]
  }
}


const industry = {
  'smart-campus': ['Grid intake', 'Solar array', 'Battery', 'Building load'],
  'ai-compute': ['Token gateway', 'KV cache', 'GPU pool', 'Token egress'],
  'supply-chain': ['Port intake', 'Cold storage', 'Rail transfer', 'Delivery'],
  finance: ['Order ingress', 'Risk engine', 'Matching', 'Trade ledger'],
  'agent-eval': ['Test queue', 'Agent runner', 'Judge pool', 'Score store'],
  'revenue-example': ['Revenue intake', 'Sales pipeline', 'Bookings', 'Revenue ledger']
} satisfies Record<ScenarioId, string[]>

export function demoCharts(id: ScenarioId): NonNullable<DashboardDataset['advanced']> {
  const [a,b,c,d] = industry[id] as [string,string,string,string]
  const offset = Object.keys(industry).indexOf(id)
  const flows = [{from:a,to:b,weight:28},{from:a,to:c,weight:58},{from:b,to:d,weight:28},{from:c,to:d,weight:58}]
  return {
    flows, edges:flows,
    nodes:[a,b,c,d].map((id,i)=>({id,health:i===2?76+offset:99-i})),
    spans:[a,b,c,d,'Queue wait','Fan-out worker','Commit'].map((name,i)=>({name,start:[0,4,24,117,13,28,142][i]!+offset,duration:[165,27,94,28,12,85,14][i]!+offset*3,depth:[0,1,1,1,2,2,2][i]!})),
    dimensions:['Accuracy','Speed','Stability','Efficiency','Coverage','Safety'],
    series:['Atlas','Cinder','Meridian','Nimbus','Quartz'].slice(0,id==='agent-eval'?5:3).map((name,i)=>({name,color:['#22d3ee','#f59e0b','#a78bfa','#34d399','#fb7185'][i]!,values:Array.from({length:6},(_,j)=>62+(i*13+j*19+offset*7)%38)})),
    distributions:[b,c,d].map((name,i)=>({name,samples:Array.from({length:96},(_,j)=>3+(j*17%31)*.7+i*18+offset+(j%13===0?35+i*8:0))})),
    gauges:[a,b,c].map((name,i)=>({name,value:[99.98,97.2,96.5][i]!,threshold:[99.95,95,99][i]!}))
  }
}
function specialty(id: 'finance' | 'agent-eval', title: string, subtitle: string, labels: string[], units: string[]): DashboardDataset {
  const stages = industry[id]
  const values = id==='finance' ? [18420,1.82,99.98,32] : [1280,93.4,87.2,4.6]
  return {
    id,title,subtitle,organizationTag:id==='finance'?'MERIDIAN · MARKET RISK':'ATLAS · BENCHMARK LAB',updatedAt:'2026-04-01 10:15:00 UTC',
    kpis:labels.map((label,i)=>({id:`metric-${i}`,label,unit:units[i]!,value:values[i]!,decimals:i===0?0:2,deltaPercent:[4.2,-2.1,1.4,3.3][i]!,sparkline:Array.from({length:20},(_,j)=>values[i]!*(.88+(j*17%19)/130))})),
    roseTitle:'Workload mix',roseSubtitle:'Synthetic workload distribution',
    roseSectors:stages.map((name,i)=>({id:`slice-${i}`,name,value:30+i*11,unit:'%',color:['#22d3ee','#a78bfa','#34d399','#f59e0b'][i]!})),
    trend:{title:'Workload and variance',subtitle:'Trailing hour',primaryLabel:labels[0]!,primaryUnit:units[0]!,secondaryLabel:labels[1]!,secondaryUnit:units[1]!,warningThreshold:values[1]!*1.25,points:Array.from({length:16},(_,i)=>({timestamp:`10:${String(i*3).padStart(2,'0')}`,primary:values[0]!*(.91+i/140),secondary:values[1]!*(.88+(i*11%15)/100)}))},
    spatialTitle:'Processing lanes',spatialSubtitle:'Synthetic capacity model',spatialColumns:2,
    spatialCells:stages.map((name,i)=>({id:`lane-${i}`,code:`L-0${i+1}`,name,zone:'Simulation',utilization:73+i*7,loadValue:values[0]!/(i+1),loadUnit:units[0]!,capacityLabel:'Nominal capacity',subMetrics:[{label:labels[1]!,value:`${values[1]} ${units[1]}`}]})),
    alertsTitle:'Operations log',alerts:[{id:'demo-alert',time:'10:12:03',severity:'warning',source:stages[2]!,message:id==='finance'?'Matching tail latency exceeded its simulation budget.':'Judge disagreement triggered a second scoring pass.'}]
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

export const SCENARIO_PRESETS: Record<ScenarioId, DashboardDataset> = {
  ...BASE,
  finance:specialty('finance','Meridian Market Risk Cockpit','Order flow, matching latency and risk guardrails',['Order rate','Matching latency','Risk coverage','Circuit headroom'],['orders/s','ms','%','%']),
  'agent-eval':specialty('agent-eval','Atlas Multi-Agent Evaluation','Compare simulated agents across six benchmark dimensions',['Evaluated tasks','Pass rate','Judge agreement','Cost per run'],['tasks','%','%','credits']),
  'revenue-example': {
    ...specialty('finance','Northstar 收入与成本目标','收入增长与每单成本样例',['季度收入','平均订单金额','转化率','现金跑道'],['$','$','%','个月']),
    id: 'revenue-example',
    organizationTag: 'NORTHSTAR · REVENUE OPS',
    kpis: [{
      id: 'metric-revenue', label: '季度收入', value: 720000, unit: '$', aggregation: 'sum', decimals: 0,
      deltaPercent: 18.4, sparkline: [0, 65000, 132000, 280000, 368000, 455000, 640000, 720000],
      accent: '#34d399', cumulative: true,
      observations: seededRevenueObservations()
    }, {
      id: 'metric-orders', label: '季度订单', value: 8000, unit: '单', aggregation: 'count', decimals: 0,
      deltaPercent: 12.6, sparkline: [0, 720, 1500, 3050, 4100, 5200, 7000, 8000],
      accent: '#22d3ee', cumulative: true
    }, {
      id: 'metric-cost-per-order', label: '每单成本', value: 12.4, unit: '$ / 单', aggregation: 'average', decimals: 2,
      deltaPercent: -4.2, sparkline: [16.2, 15.8, 15.1, 14.7, 14.1, 13.5, 12.9, 12.4],
      accent: '#f59e0b', observations: seededCostObservations()
    }]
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
  author: 'Grid Ops',
  text: 'Battery islanding drill completed; reserve dispatch verified.',
  color: '#34d399',
  metricId: '',
  chartId: 'trend'
}]

export function cloneScenarioDataset(id: ScenarioId): DashboardDataset {
  return JSON.parse(JSON.stringify(SCENARIO_PRESETS[id])) as DashboardDataset
}
