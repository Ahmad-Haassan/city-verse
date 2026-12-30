from __future__ import annotations

import math
from collections import Counter
from typing import Any, Dict, List

import numpy as np
from scipy import stats

from .proofs import build_proof, fmt, sanitize_value


def _validate_numeric_list(values: list[float], name: str = "values") -> np.ndarray:
    """Validate that input is a non-empty sequence of finite real numbers."""
    if values is None or len(values) == 0:
        raise ValueError(f"{name} must be a non-empty list of numbers.")
    cleaned: List[float] = []
    for idx, val in enumerate(values):
        if isinstance(val, bool) or not isinstance(val, (int, float, np.number)):
            raise ValueError(f"{name}[{idx}] must be numeric, got {type(val).__name__}.")
        f_val = float(val)
        if not math.isfinite(f_val):
            raise ValueError(f"{name}[{idx}] must be finite (no NaN or Inf).")
        cleaned.append(f_val)
    return np.asarray(cleaned, dtype=np.float64)


def _classify_skewness(skewness: float) -> str:
    """Classify distribution shape from Fisher-Pearson skewness."""
    if abs(skewness) < 0.5:
        return "Symmetric"
    if 0.5 <= skewness < 1.0:
        return "Moderately Right-Skewed"
    if skewness >= 1.0:
        return "Highly Right-Skewed"
    if -1.0 < skewness <= -0.5:
        return "Moderately Left-Skewed"
    return "Highly Left-Skewed"


def _compute_modes(arr: np.ndarray) -> tuple[list[float], str]:
    """Compute statistical mode(s), distinguishing unimodal, multimodal, and no unique mode."""
    n = len(arr)
    if n == 1:
        return [float(arr[0])], "unimodal"
    counts = Counter(float(x) for x in arr)
    max_freq = max(counts.values())
    if max_freq == 1:
        return [], "no_unique_mode"
    modes = sorted(val for val, freq in counts.items() if freq == max_freq)
    if len(modes) == len(counts) and len(counts) > 1:
        return [], "no_unique_mode"
    mode_type = "unimodal" if len(modes) == 1 else "multimodal"
    return modes, mode_type


def _build_histogram(arr: np.ndarray) -> list[dict[str, Any]]:
    """Construct histogram bin objects with counts and probability densities."""
    n = len(arr)
    if float(np.ptp(arr)) == 0.0:
        val = float(arr[0])
        width = 1.0
        return [
            {
                "bin": f"{val - 0.5:.2f} to {val + 0.5:.2f}",
                "bin_start": val - 0.5,
                "bin_end": val + 0.5,
                "count": int(n),
                "density": float(n / (n * width)),
            }
        ]

    num_bins = min(20, max(5, int(math.ceil(math.log2(n) + 1))))
    counts, edges = np.histogram(arr, bins=num_bins)
    densities, _ = np.histogram(arr, bins=edges, density=True)
    bins_out: list[dict[str, Any]] = []
    for i in range(len(counts)):
        start = float(edges[i])
        end = float(edges[i + 1])
        bins_out.append(
            {
                "bin": f"{start:.2f}–{end:.2f}",
                "bin_start": start,
                "bin_end": end,
                "count": int(counts[i]),
                "density": float(densities[i]),
            }
        )
    return bins_out


def compute_clo1(
    values: list[float],
    target_value: float | None = None,
    chebyshev_k: float = 2.0,
) -> dict[str, Any]:
    """Compute CLO-1 descriptive statistics, box plot quartiles, Z-scores, Chebyshev bounds, and 5-part proofs."""
    arr = _validate_numeric_list(values, name="values")
    if isinstance(chebyshev_k, bool) or not isinstance(chebyshev_k, (int, float, np.number)):
        raise ValueError("chebyshev_k must be a finite number greater than 1.")
    k_val = float(chebyshev_k)
    if not math.isfinite(k_val) or k_val <= 1.0:
        raise ValueError("chebyshev_k must be strictly greater than 1.")

    if target_value is not None:
        if isinstance(target_value, bool) or not isinstance(target_value, (int, float, np.number)):
            raise ValueError("target_value must be a finite number.")
        target_f = float(target_value)
        if not math.isfinite(target_f):
            raise ValueError("target_value must be finite.")
    else:
        target_f = None

    n = int(len(arr))
    total_sum = float(np.sum(arr))
    mean = float(np.mean(arr))
    median = float(np.median(arr))
    modes, mode_type = _compute_modes(arr)

    min_val = float(np.min(arr))
    max_val = float(np.max(arr))
    data_range = max_val - min_val

    pop_var = float(np.var(arr, ddof=0))
    pop_std = float(np.sqrt(pop_var))
    sample_var = float(np.var(arr, ddof=1)) if n > 1 else 0.0
    sample_std = float(np.sqrt(sample_var)) if n > 1 else 0.0

    # Coefficient of variation: guard against zero mean and constant arrays
    if sample_std == 0.0:
        cv_pct: float | None = 0.0
    elif abs(mean) < 1e-15:
        cv_pct = None
    else:
        cv_pct = (sample_std / abs(mean)) * 100.0

    # Quartiles & box plot summary
    q1 = float(np.percentile(arr, 25))
    q2 = median
    q3 = float(np.percentile(arr, 75))
    iqr = q3 - q1
    lower_fence = q1 - 1.5 * iqr
    upper_fence = q3 + 1.5 * iqr
    sorted_vals = np.sort(arr)
    outliers = [float(x) for x in sorted_vals if x < lower_fence or x > upper_fence]
    non_outliers = [float(x) for x in sorted_vals if lower_fence <= x <= upper_fence]
    whisker_low = min(non_outliers) if non_outliers else q1
    whisker_high = max(non_outliers) if non_outliers else q3

    # Skewness: scipy.stats.skew returns NaN when pop_std == 0
    if pop_std == 0.0:
        skewness = 0.0
    else:
        skew_raw = float(stats.skew(arr, bias=True))
        skewness = 0.0 if not math.isfinite(skew_raw) else skew_raw
    distribution_shape = _classify_skewness(skewness)

    # Z-scores
    if sample_std == 0.0:
        z_scores = [0.0 for _ in arr]
    else:
        z_scores = [float((x - mean) / sample_std) for x in arr]

    effective_target = target_f if target_f is not None else max_val
    if sample_std == 0.0:
        effective_z = 0.0 if effective_target == mean else None
        target_z_score = (0.0 if target_f == mean else None) if target_f is not None else None
    else:
        effective_z = (effective_target - mean) / sample_std
        target_z_score = ((target_f - mean) / sample_std) if target_f is not None else None

    # Chebyshev's theorem
    chebyshev_min_prop = 1.0 - (1.0 / (k_val ** 2))
    chebyshev_low = mean - k_val * sample_std
    chebyshev_high = mean + k_val * sample_std
    within_mask = (arr >= chebyshev_low - 1e-12) & (arr <= chebyshev_high + 1e-12)
    chebyshev_emp_prop = float(np.mean(within_mask))

    histogram = _build_histogram(arr)

    # 5-part mathematical proofs
    sq_dev_sum = float(np.sum((arr - mean) ** 2))
    denom_var = (n - 1) if n > 1 else 1

    mean_proof = build_proof(
        title="Sample Mean",
        formula="x̄ = (Σ xᵢ) / n",
        inputs={"n": n, "sum_x": total_sum},
        substitution=f"x̄ = {fmt(total_sum)} / {n}",
        result=f"x̄ = {fmt(mean)}",
        interpretation=(
            f"The arithmetic average across {n} observations is {fmt(mean)}, "
            "representing the balance point of the distribution."
        ),
    )

    var_proof = build_proof(
        title="Sample Variance & Standard Deviation",
        formula="s² = Σ(xᵢ - x̄)² / (n - 1),   s = √s²",
        inputs={"n": n, "sum_sq_dev": sq_dev_sum, "df": n - 1 if n > 1 else 0},
        substitution=(
            f"s² = {fmt(sq_dev_sum)} / {denom_var} = {fmt(sample_var)},   s = √{fmt(sample_var)}"
            if n > 1
            else "n = 1, so sample variance and standard deviation are 0"
        ),
        result=f"s² = {fmt(sample_var)},   s = {fmt(sample_std)}",
        interpretation=(
            "All values are identical (zero spread)."
            if sample_std == 0.0
            else f"Typical deviations from the mean ({fmt(mean)}) are approximately {fmt(sample_std)} units."
        ),
    )

    if cv_pct is None:
        cv_sub = f"CV = ({fmt(sample_std)} / |0|) × 100%"
        cv_res = "undefined (mean is 0)"
        cv_interp = "Coefficient of variation is undefined when the sample mean is zero and standard deviation is positive."
    else:
        cv_sub = (
            f"CV = ({fmt(sample_std)} / |{fmt(mean)}|) × 100%"
            if sample_std > 0.0
            else f"CV = (0 / |{fmt(mean)}|) × 100%"
        )
        cv_res = f"CV = {fmt(cv_pct, 2)}%"
        cv_interp = (
            "Zero relative dispersion because all observations are constant."
            if sample_std == 0.0
            else f"The standard deviation is {fmt(cv_pct, 2)}% of the magnitude of the mean, enabling scale-free comparison."
        )

    cv_proof = build_proof(
        title="Coefficient of Variation",
        formula="CV = (s / |x̄|) × 100%",
        inputs={"s": sample_std, "mean": mean},
        substitution=cv_sub,
        result=cv_res,
        interpretation=cv_interp,
    )

    if sample_std == 0.0:
        z_sub = f"z = ({fmt(effective_target)} - {fmt(mean)}) / 0"
        z_res = "z = 0.0000" if effective_z == 0.0 else "undefined (s = 0)"
        z_interp = "Because sample standard deviation is 0, standardized distance is 0 at the mean and undefined elsewhere."
    else:
        z_sub = f"z = ({fmt(effective_target)} - {fmt(mean)}) / {fmt(sample_std)}"
        z_res = f"z = {fmt(effective_z)}"
        direction = "above" if (effective_z or 0.0) >= 0 else "below"
        z_interp = (
            f"The target observation ({fmt(effective_target)}) lies {fmt(abs(effective_z or 0.0))} "
            f"standard deviations {direction} the mean."
        )

    z_proof = build_proof(
        title="Z-Score Standardization",
        formula="z = (x - x̄) / s",
        inputs={"x": effective_target, "mean": mean, "s": sample_std},
        substitution=z_sub,
        result=z_res,
        interpretation=z_interp,
    )

    cheb_proof = build_proof(
        title="Chebyshev's Theorem",
        formula="P(|X - μ| < kσ) ≥ 1 - 1/k²   (for k > 1)",
        inputs={
            "k": k_val,
            "mean": mean,
            "s": sample_std,
            "lower_bound": chebyshev_low,
            "upper_bound": chebyshev_high,
        },
        substitution=f"1 - 1 / ({fmt(k_val, 2)})² = 1 - {fmt(1.0 / (k_val ** 2))}",
        result=(
            f"Theoretical minimum ≥ {fmt(chebyshev_min_prop * 100, 2)}%  |  "
            f"Empirical within [{fmt(chebyshev_low)}, {fmt(chebyshev_high)}] = {fmt(chebyshev_emp_prop * 100, 2)}%"
        ),
        interpretation=(
            f"Regardless of distribution shape, at least {fmt(chebyshev_min_prop * 100, 2)}% of values must fall "
            f"within ±{fmt(k_val, 2)} standard deviations; empirically {fmt(chebyshev_emp_prop * 100, 2)}% do."
        ),
    )

    return sanitize_value(
        {
            "count": n,
            "n": n,
            "mean": mean,
            "median": median,
            "modes": modes,
            "mode_type": mode_type,
            "min": min_val,
            "max": max_val,
            "range": data_range,
            "sample_variance": sample_var,
            "population_variance": pop_var,
            "sample_std": sample_std,
            "population_std": pop_std,
            "cv_pct": cv_pct,
            "quartiles": {
                "q1": q1,
                "q2": q2,
                "q3": q3,
                "iqr": iqr,
                "lower_fence": lower_fence,
                "upper_fence": upper_fence,
                "whisker_low": whisker_low,
                "whisker_high": whisker_high,
                "outliers": outliers,
            },
            "q1": q1,
            "q2": q2,
            "q3": q3,
            "iqr": iqr,
            "whisker_low": whisker_low,
            "whisker_high": whisker_high,
            "outliers": outliers,
            "skewness": skewness,
            "distribution_shape": distribution_shape,
            "target_value": target_f,
            "target_z_score": target_z_score,
            "z_scores": z_scores,
            "chebyshev": {
                "k": k_val,
                "min_proportion": chebyshev_min_prop,
                "empirical_proportion": chebyshev_emp_prop,
                "lower_bound": chebyshev_low,
                "upper_bound": chebyshev_high,
            },
            "chebyshev_k": k_val,
            "chebyshev_min_proportion": chebyshev_min_prop,
            "chebyshev_empirical_proportion": chebyshev_emp_prop,
            "histogram": histogram,
            "proofs": [mean_proof, var_proof, cv_proof, z_proof, cheb_proof],
        }
    )
