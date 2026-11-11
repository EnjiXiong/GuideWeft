"""Shared UTF-16 input bounds; validation never truncates a user's draft."""
GOAL_MAX = 1000
QUESTION_MAX = 1200


def utf16_length(text):
    return len(text.encode('utf-16-le', errors='surrogatepass')) // 2


def _validate(value, limit, label, required=False):
    if not isinstance(value, str):
        raise ValueError(label + '需要是文字。')
    text = value.strip()
    if required and not text:
        raise ValueError('请先填写' + label + '。')
    if utf16_length(text) > limit:
        raise ValueError(f'{label}最多 {limit} 个字符（表情可能计作 2 个）。请缩短后重试；原文已保留。')
    return text


def validate_goal(value, required=False):
    return _validate(value, GOAL_MAX, '任务目标', required)


def validate_question(value):
    return _validate(value, QUESTION_MAX, '问题')
