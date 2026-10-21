#!/usr/bin/env bash
set -euo pipefail
sageweb_source_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
sageweb_design_dir="$(dirname -- "$sageweb_source_dir")"
sageweb_build_dir="$sageweb_source_dir/build"
mkdir -p "$sageweb_build_dir"
for sageweb_pass in 1 2; do
  xelatex -interaction=nonstopmode -halt-on-error -file-line-error \
    -output-directory="$sageweb_build_dir" \
    "$sageweb_source_dir/SAGE-Web_项目设计与执行方案_zh.tex" \
    > "$sageweb_build_dir/xelatex-pass-${sageweb_pass}.txt"
done
cp "$sageweb_build_dir/SAGE-Web_项目设计与执行方案_zh.pdf" \
   "$sageweb_design_dir/SAGE-Web_项目设计与执行方案_zh.pdf"
printf '%s\n' "$sageweb_design_dir/SAGE-Web_项目设计与执行方案_zh.pdf"
