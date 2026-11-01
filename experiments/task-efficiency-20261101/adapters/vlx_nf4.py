"""Declared desktop adaptation of the pinned official VLX-Seek loader.

The author checkpoint is unchanged. Language Linear weights use bitsandbytes NF4
double quantization; vision towers/projectors/region encoder and lm_head stay BF16.
Use SDPA and the installed PyTorch linear-attention fallback. No author-speed claim.
"""
from pathlib import Path
import sys
import time


def load_worker(upstream, checkpoint):
    import torch
    from transformers import AutoTokenizer, BitsAndBytesConfig
    sys.path.insert(0, str(Path(upstream).resolve()))
    from vlx_seek.models.vlx_seek_1_5 import VLXSeek1_5ForCausalLM
    from vlx_seek.models.vlx_seek_1_5 import builder

    def load(model_path, device=None, dtype=None):
        config = BitsAndBytesConfig(
            load_in_4bit=True, bnb_4bit_quant_type='nf4',
            bnb_4bit_use_double_quant=True, bnb_4bit_compute_dtype=torch.bfloat16,
            # Transformers 5 matches full-name prefixes, not arbitrary path parts.
            llm_int8_skip_modules=['lm_head', 'model.vision_tower', 'model.vision_tower_aux',
                                  'model.mm_projector', 'model.mm_projector_aux', 'model.object_vp_extractor'])
        tokenizer = AutoTokenizer.from_pretrained(model_path, use_fast=True, local_files_only=True)
        model = VLXSeek1_5ForCausalLM.from_pretrained(
            model_path, low_cpu_mem_usage=True, local_files_only=True,
            quantization_config=config, dtype=torch.bfloat16,
            attn_implementation='sdpa', device_map={'': 'cuda:0'})
        primary = model.get_vision_tower()
        auxiliary = model.get_vision_tower_aux()
        if not primary.is_loaded or not auxiliary.is_loaded:
            raise RuntimeError('Expected checkpoint-contained loaded visual towers')
        # The checkpoint loader already placed all modules. Recasting the whole
        # quantized model would invalidate the declared mixed-precision deployment.
        for name, module in model.named_modules():
            if any(part in name for part in ['vision_tower', 'mm_projector', 'object_vp_extractor']):
                if module.__class__.__name__ == 'Linear4bit':
                    raise RuntimeError('Unexpected quantization of visual module: '+name)
        return tokenizer, model, (primary.image_processor, auxiliary.image_processor)

    builder.load_pretrained_model = load
    from vlx_seek_worker import VLXSeekWorker
    start = time.perf_counter()
    worker = VLXSeekWorker(str(Path(checkpoint).resolve()), device='cuda:0')
    torch.cuda.synchronize()
    return worker, {'loadSeconds': time.perf_counter()-start,
                    'allocatedBytes': torch.cuda.memory_allocated(),
                    'reservedBytes': torch.cuda.memory_reserved(),
                    'quantizedLinearModules': sum(m.__class__.__name__=='Linear4bit' for m in worker.model.modules())}


def predict(worker, image, query, boxes, language):
    import torch
    from vlx_seek.task_templates import build_prompt
    question = build_prompt('vlx_seek_1_5', 'grounding_single', query, lang=language)
    torch.cuda.synchronize()
    start = time.perf_counter()
    result = worker.predict(image, question, bbox_list=boxes, max_new_tokens=128, temperature=0)
    torch.cuda.synchronize()
    return result, (time.perf_counter()-start)*1000


def selected_target(result, candidates):
    """Do not credit an unparseable answer as a correct absent-target rejection."""
    import re
    refs = result.get('result_bbox_list', [])
    matches = [re.fullmatch(r'<obj(\d+)>', r.get('object_index', '')) for r in refs]
    if any(m is None for m in matches):
        return None, False
    indexes = [int(m.group(1)) for m in matches]
    raw_indexes = [int(v) for v in re.findall(r'<obj(\d+)>', result.get('answer', ''))]
    if len(indexes)==1 and raw_indexes==indexes and 0<=indexes[0]<len(candidates):
        return candidates[indexes[0]]['id'], True
    if not indexes and re.search(r'\bNone\b', result.get('answer',''), flags=re.I) and not re.search(r'<obj\d+>', result.get('answer','')):
        return None, True
    return None, False
