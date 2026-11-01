# Recomputed pilot statistics

All-request latency retains failures. Quantiles use NumPy linear interpolation. Repeats are aggregated before paired resampling. Intervals at 100% can be degenerate and do not establish population perfection.

## Routing: quiet replication (primary latency)

Independent resampling units: 48 (case).

| Arm | Correct / requests | Calls | Median ms | p95 ms | Success median ms |
|---|---:|---:|---:|---:|---:|
| model | 138/144 | 135 | 736.855 | 981.978 | 743.665 |
| hybrid | 144/144 | 60 | 0.149 | 895.946 | 0.149 |

| Paired difference | Endpoint | Mean difference | Cluster bootstrap 95% CI |
|---|---|---:|---:|
| hybrid_minus_model | accuracy | 4.167 percentage points | [0.000, 10.417] |
| hybrid_minus_model | calls | -0.521 calls/request | [-0.667, -0.375] |
| hybrid_minus_model | latencyMs | -405.881 ms | [-513.380, -296.902] |

## Routing: initial run during downloads

Independent resampling units: 48 (case).

| Arm | Correct / requests | Calls | Median ms | p95 ms | Success median ms |
|---|---:|---:|---:|---:|---:|
| model | 138/144 | 135 | 708.146 | 1016.795 | 704.236 |
| hybrid | 144/144 | 60 | 0.153 | 944.890 | 0.153 |

| Paired difference | Endpoint | Mean difference | Cluster bootstrap 95% CI |
|---|---|---:|---:|
| hybrid_minus_model | accuracy | 4.167 percentage points | [0.000, 10.417] |
| hybrid_minus_model | calls | -0.521 calls/request | [-0.667, -0.375] |
| hybrid_minus_model | latencyMs | -375.506 ms | [-496.061, -255.222] |

## Target selection: resident local model versus API

Independent resampling units: 24 (page).

| Arm | Correct / requests | Calls | Median ms | p95 ms | Success median ms |
|---|---:|---:|---:|---:|---:|
| deepseek | 144/144 | 144 | 600.711 | 956.198 | 600.711 |
| vlx | 144/144 | 144 | 1820.448 | 1885.821 | 1820.448 |
| literal | 108/144 | 0 | 0.006 | 0.024 | 0.006 |

| Paired difference | Endpoint | Mean difference | Cluster bootstrap 95% CI |
|---|---|---:|---:|
| vlx_minus_deepseek | accuracy | 0.000 percentage points | [0.000, 0.000] |
| vlx_minus_deepseek | calls | 0.000 calls/request | [0.000, 0.000] |
| vlx_minus_deepseek | latencyMs | 1190.036 ms | [1159.790, 1218.613] |
| literal_minus_deepseek | accuracy | -25.000 percentage points | [-35.417, -14.583] |
| literal_minus_deepseek | calls | -1.000 calls/request | [-1.000, -1.000] |
| literal_minus_deepseek | latencyMs | -630.233 ms | [-663.578, -599.170] |
