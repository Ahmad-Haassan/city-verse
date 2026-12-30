from __future__ import annotations

import math
from typing import Any, Dict

import numpy as np


def sanitize_value(value: Any) -> Any:
    """Recursively convert NumPy types to native Python primitives and handle NaN/Inf cleanly."""
    if value is None:
        return None
    if isinstance(value, (bool, np.bool_)):
        return bool(value)
    if isinstance(value, (int, np.integer)):
        return int(value)
    if isinstance(value, (float, np.floating)):
        f_val = float(value)
        if math.isnan(f_val) or math.isinf(f_val):
            return None
        return f_val
    if isinstance(value, str):
        return value
    if isinstance(value, np.ndarray):
        return [sanitize_value(item) for item in value.tolist()]
    if isinstance(value, (list, tuple)):
        return [sanitize_value(item) for item in value]
    if isinstance(value, dict):
        return {str(k): sanitize_value(v) for k, v in value.items()}
    return value


def fmt(value: float | int | None, decimals: int = 4) -> str:
    """Format a numeric value cleanly for mathematical proof strings."""
    if value is None:
        return "undefined"
    if isinstance(value, (int, np.integer)) and not isinstance(value, bool):
        return str(int(value))
    f_val = float(value)
    if math.isnan(f_val) or math.isinf(f_val):
        return "undefined"
    if abs(f_val) >= 1e6 or (0 < abs(f_val) < 1e-4):
        return f"{f_val:.{decimals}e}"
    return f"{f_val:.{decimals}f}"


def build_proof(
    title: str,
    formula: str,
    inputs: Dict[str, Any],
    substitution: str,
    result: str,
    interpretation: str,
) -> Dict[str, Any]:
    """Build a structured 5-part (plus title) mathematical proof dictionary matching MathProof."""
    return {
        "title": str(title),
        "formula": str(formula),
        "inputs": sanitize_value(inputs),
        "substitution": str(substitution),
        "result": str(result),
        "interpretation": str(interpretation),
    }
