"""Reproduce descriptive paired-cluster inference without treating repeats as tasks.

Requires NumPy; optional plots also require Matplotlib. No private traces are read.
"""
import argparse
import json
import math
from collections import Counter
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent
SEED = 20261101
RESAMPLES = 10000


def read(name):
    return [json.loads(line) for line in (ROOT / 'results' / name).read_text().splitlines()]


def interval(values):
    return np.quantile(values, [.025, .975]).tolist()


def wilson(success, n):
    z = 1.959963984540054
    center = (success/n + z*z/(2*n)) / (1+z*z/n)
    half = z*math.sqrt(success/n*(1-success/n)/n+z*z/(4*n*n)) / (1+z*z/n)
    return [center-half, center+half]


def describe(rows):
    lat = np.array([r['latencyMs'] for r in rows])
    good = [r['latencyMs'] for r in rows if r['correct']]
    return {
        'requests': len(rows), 'correct': sum(r['correct'] for r in rows),
        'valid': sum(r['valid'] for r in rows),
        'calls': sum(r.get('calls', 1) for r in rows),
        'meanMs': float(lat.mean()), 'sdMs': float(lat.std(ddof=1)),
        'medianMs': float(np.median(lat)), 'p95Ms': float(np.quantile(lat, .95)),
        'minMs': float(lat.min()), 'maxMs': float(lat.max()),
        'successfulMedianMs': float(np.median(good)) if good else None,
        'successfulP95Ms': float(np.quantile(good, .95)) if good else None,
        'runtimeErrors': dict(Counter(r['error'] for r in rows if r.get('error'))),
        'failedCases': dict(Counter(r['case'] for r in rows if not r['correct'])),
        'promptTokens': sum(r.get('promptTokens', 0) for r in rows),
        'completionTokens': sum(r.get('completionTokens', 0) for r in rows),
        'cacheHitTokens': sum(r.get('cacheHitTokens', 0) for r in rows),
    }


def paired(rows, cluster, arms, pairs):
    units = sorted({r[cluster] for r in rows})
    # Resample the same cluster indices for every arm and endpoint.
    draws = np.random.default_rng(SEED).integers(0, len(units), (RESAMPLES, len(units)))
    measures = {'accuracy': lambda r: float(r['correct']),
                'calls': lambda r: float(r.get('calls', 1)),
                'latencyMs': lambda r: r['latencyMs']}
    output = {'clusters': len(units), 'clusterKey': cluster, 'arms': {}, 'differences': {}}
    estimates = {}
    for arm in arms:
        selected = [r for r in rows if r['arm'] == arm]
        output['arms'][arm] = describe(selected)
        estimates[arm] = {}
        for name, fn in measures.items():
            values = np.array([np.mean([fn(r) for r in selected if r[cluster] == u]) for u in units])
            assert np.isfinite(values).all(), 'An arm is missing a paired cluster'
            estimates[arm][name] = values
            output['arms'][arm][name + 'ClusterMean'] = float(values.mean())
            output['arms'][arm][name + 'ClusterCI95'] = interval(values[draws].mean(axis=1))
    for left, right in pairs:
        differences = {}
        for name in measures:
            delta = estimates[left][name] - estimates[right][name]
            differences[name] = {'estimate': float(delta.mean()),
                                 'ci95': interval(delta[draws].mean(axis=1))}
        output['differences'][left + '_minus_' + right] = differences
    return output


def check_complete(rows, filename, arms):
    schedule = json.loads((ROOT / 'fixtures' / filename).read_text())
    expected = {(r['index'], r['case'], r['repeat'], r['arm']) for r in schedule}
    actual = {(r['index'], r['case'], r['repeat'], r['arm']) for r in rows}
    assert len(rows) == len(expected) and actual == expected, 'Missing/duplicated/mismatched trial'
    assert set(r['arm'] for r in rows) == set(arms)
    assert all(math.isfinite(r['latencyMs']) and r['latencyMs'] >= 0 for r in rows)


def table(title, result):
    lines = [f'## {title}', '', f"Independent resampling units: {result['clusters']} ({result['clusterKey']}).", '',
             '| Arm | Correct / requests | Calls | Median ms | p95 ms | Success median ms |',
             '|---|---:|---:|---:|---:|---:|']
    for name, a in result['arms'].items():
        lines.append(f"| {name} | {a['correct']}/{a['requests']} | {a['calls']} | {a['medianMs']:.3f} | {a['p95Ms']:.3f} | {a['successfulMedianMs']:.3f} |")
    lines += ['', '| Paired difference | Endpoint | Mean difference | Cluster bootstrap 95% CI |',
              '|---|---|---:|---:|']
    for pair, differences in result['differences'].items():
        for endpoint, d in differences.items():
            scale = 100 if endpoint == 'accuracy' else 1
            unit = ' percentage points' if endpoint == 'accuracy' else (' ms' if endpoint == 'latencyMs' else ' calls/request')
            lines.append(f"| {pair} | {endpoint} | {d['estimate']*scale:.3f}{unit} | [{d['ci95'][0]*scale:.3f}, {d['ci95'][1]*scale:.3f}] |")
    return '\n'.join(lines)


def plots(data):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    plt.rcParams.update({'font.size': 10, 'svg.fonttype': 'none', 'svg.hashsalt': 'sage-20261101'})
    fig, axes = plt.subplots(2, 2, figsize=(11, 7.2), layout='constrained')
    colors = ['#366899', '#b05a36', '#5f8264']
    for col, (label, rows, arms, cluster) in enumerate(data):
        for i, arm in enumerate(arms):
            vals = sorted(r['latencyMs'] for r in rows if r['arm'] == arm)
            axes[0, col].step(vals, np.arange(1, len(vals)+1)/len(vals), where='post', label=arm, color=colors[i])
            units = sorted({r[cluster] for r in rows})
            acc = [np.mean([r['correct'] for r in rows if r['arm'] == arm and r[cluster] == u]) for u in units]
            # Deterministic jitter displays every unit, not every repeated request.
            jitter = np.random.default_rng(SEED+i).uniform(-.13, .13, len(acc))
            axes[1, col].scatter(i+jitter, np.array(acc)*100, s=24, alpha=.65, color=colors[i])
            axes[1, col].plot([i-.22, i+.22], [np.mean(acc)*100]*2, color='black', lw=2)
        axes[0, col].set_xscale('symlog', linthresh=1)
        axes[0, col].set(xlabel='All-request latency (ms; linear below 1 ms)', ylabel='Cumulative fraction', title=label)
        axes[0, col].legend(frameon=False)
        axes[1, col].set(xticks=range(len(arms)), xticklabels=arms, ylim=(-5, 105), ylabel='Accuracy per independent unit (%)', xlabel=cluster+'; black line = mean')
        for ax in axes[:, col]:
            ax.spines[['top', 'right']].set_visible(False)
            ax.grid(axis='y', alpha=.18)
    svg = ROOT/'results/accuracy-latency.svg'
    fig.savefig(svg, metadata={'Date': None})
    svg.write_text('\n'.join(line.rstrip() for line in svg.read_text().splitlines())+'\n')
    fig.savefig(ROOT/'results/accuracy-latency.png', dpi=180)
    plt.close(fig)


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--plots', action='store_true')
    args = parser.parse_args()
    first = read('intention-attempt1.jsonl')
    quiet = read('intention-quiet.jsonl')
    ground = read('grounding-attempt1.jsonl')
    guide = read('guidance-attempt1.jsonl')
    for rows in [first, quiet]: check_complete(rows, 'intention-schedule.json', ['model', 'hybrid'])
    check_complete(ground, 'grounding-schedule.json', ['deepseek', 'vlx', 'literal'])
    assert len(guide) == 24 and len({r['case'] for r in guide}) == 24
    result = {'method': {'seed': SEED, 'resamples': RESAMPLES, 'interval': 'paired cluster percentile 95%',
                         'interpretation': 'Resource-bounded synthetic pilot; no human or population-level equivalence claim'},
              'routingQuiet': paired(quiet, 'case', ['model', 'hybrid'], [('hybrid', 'model')]),
              'routingUnderDownload': paired(first, 'case', ['model', 'hybrid'], [('hybrid', 'model')]),
              'grounding': paired(ground, 'page', ['deepseek', 'vlx', 'literal'], [('vlx', 'deepseek'), ('literal', 'deepseek')]),
              'guidance': describe(guide)}
    result['guidance']['wilsonCI95'] = wilson(result['guidance']['correct'], 24)
    result['guidance']['failures'] = dict(Counter(f for r in guide for f in r['failures']))
    result['groundingStrata'] = {}
    for key in ['kind', 'language']:
        result['groundingStrata'][key] = {value: paired([r for r in ground if r[key] == value], 'page',
            ['deepseek', 'vlx', 'literal'], [('vlx', 'deepseek')]) for value in sorted({r[key] for r in ground})}
    result['routingFamilies'] = {family: {arm: describe([r for r in quiet if r['family'] == family and r['arm'] == arm])
        for arm in ['model', 'hybrid']} for family in sorted({r['family'] for r in quiet})}
    (ROOT/'results/analysis.json').write_text(json.dumps(result, indent=2)+'\n')
    tables = ['# Recomputed pilot statistics', '',
              'All-request latency retains failures. Quantiles use NumPy linear interpolation. Repeats are aggregated before paired resampling. Intervals at 100% can be degenerate and do not establish population perfection.', '',
              table('Routing: quiet replication (primary latency)', result['routingQuiet']), '',
              table('Routing: initial run during downloads', result['routingUnderDownload']), '',
              table('Target selection: resident local model versus API', result['grounding'])]
    (ROOT/'results/TABLES.md').write_text('\n'.join(tables)+'\n')
    if args.plots: plots([('Intention routing', quiet, ['model', 'hybrid'], 'case'),
                         ('Target selection', ground, ['deepseek', 'vlx', 'literal'], 'page')])
    print(json.dumps({'validatedTrials': len(first)+len(quiet)+len(ground)+len(guide), 'outputs': ['analysis.json', 'TABLES.md']}))
