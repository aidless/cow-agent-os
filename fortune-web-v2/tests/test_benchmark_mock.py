"""benchmark --mock 离线冒烟:无 key 也能端到端跑完统计与落盘结构。

钉住三件事:MockBackend 回确定性文本、系统提示要 JSON 时回合法 JSON、
run_benchmark(use_mock=True) 产出带 mode=mock 标记的完整结果(不得被当质量证据)。
"""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def test_mock_backend_returns_text_and_json():
    from benchmark_llm import MockBackend

    backend = MockBackend()
    text = backend.chat([{"role": "user", "content": "今年事业如何?"}])
    assert isinstance(text, str) and "冒烟" in text

    json_text = backend.chat(
        [
            {"role": "system", "content": "严格输出合法 JSON,不要额外文字"},
            {"role": "user", "content": "排盘如下,请解读"},
        ]
    )
    parsed = json.loads(json_text)
    assert parsed["summary"] == "示例摘要"
    assert len(parsed["sections"]) == 3


def test_run_benchmark_mock_end_to_end():
    from benchmark_llm import run_benchmark

    results = run_benchmark(runs_per_prompt=1, use_mock=True)
    assert results["mode"].startswith("mock-offline-smoke")
    assert len(results["prompts"]) == 8
    assert "mock" in results["overall"]
    for prompt in results["prompts"]:
        runs = prompt["backends"]["mock"]["runs"]
        assert len(runs) == 1 and "score" in runs[0]
