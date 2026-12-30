from __future__ import annotations

import math
from typing import Any, Dict, List

import numpy as np
from scipy import stats

from .proofs import build_proof, fmt, sanitize_value


def _draw_population(
    rng: np.random.Generator,
    distribution: str,
    param1: float,
    param2: float,
    size: int | tuple[int, int],
) -> np.ndarray:
    if distribution == "uniform":
        return rng.uniform(param1, param2, size=size)
    if distribution == "exponential":
        return rng.exponential(scale=param1, size=size)
    if distribution == "bimodal":
        mask = rng.random(size=size) < 0.5
        n1 = rng.normal(loc=param1, scale=1.0, size=size)
        n2 = rng.normal(loc=param2, scale=1.0, size=size)
        return np.where(mask, n1, n2)
    if distribution == "skewed_right":
        return rng.gamma(shape=param1, scale=param2, size=size)
    if distribution == "normal":
        sigma = max(0.1, param2)
        return rng.normal(loc=param1, scale=sigma, size=size)
    raise ValueError(
        f"Unsupported distribution '{distribution}'. "
        "Must be one of: uniform, exponential, bimodal, skewed_right, normal."
    )


def _theoretical_moments(distribution: str, param1: float, param2: float) -> tuple[float, float, str]:
    if distribution == "uniform":
        if param1 >= param2:
            raise ValueError(f"Uniform distribution requires param1 (a) < param2 (b), got {param1} >= {param2}.")
        mean = (param1 + param2) / 2.0
        std = (param2 - param1) / math.sqrt(12.0)
        desc = f"Uniform(a={fmt(param1, 2)}, b={fmt(param2, 2)})"
        return mean, std, desc
    if distribution == "exponential":
        if param1 <= 0.0:
            raise ValueError(f"Exponential distribution requires param1 (scale) > 0, got {param1}.")
        mean = param1
        std = param1
        desc = f"Exponential(scale={fmt(param1, 2)})"
        return mean, std, desc
    if distribution == "bimodal":
        mean = (param1 + param2) / 2.0
        var = 1.0 + 0.25 * ((param1 - param2) ** 2)
        std = math.sqrt(var)
        desc = f"0.5·N({fmt(param1, 2)}, 1) + 0.5·N({fmt(param2, 2)}, 1)"
        return mean, std, desc
    if distribution == "skewed_right":
        if param1 <= 0.0 or param2 <= 0.0:
            raise ValueError(f"Gamma (skewed_right) requires param1 (k) > 0 and param2 (theta) > 0.")
        mean = param1 * param2
        std = math.sqrt(param1) * param2
        desc = f"Gamma(k={fmt(param1, 2)}, θ={fmt(param2, 2)})"
        return mean, std, desc
    if distribution == "normal":
        sigma = max(0.1, param2)
        desc = f"Normal(μ={fmt(param1, 2)}, σ={fmt(sigma, 2)})"
        return param1, sigma, desc
    raise ValueError(
        f"Unsupported distribution '{distribution}'. "
        "Must be one of: uniform, exponential, bimodal, skewed_right, normal."
    )


def run_clt_simulation(
    distribution: str = "exponential",
    param1: float = 1.0,
    param2: float = 10.0,
    sample_size: int = 30,
    num_samples: int = 400,
    seed: int = 42,
) -> dict[str, Any]:
    """Run a Monte Carlo Central Limit Theorem simulation and compare against theoretical N(μ, σ²/n)."""
    for val, name in ((param1, "param1"), (param2, "param2")):
        if isinstance(val, bool) or not isinstance(val, (int, float, np.number)) or not math.isfinite(float(val)):
            raise ValueError(f"{name} must be a finite number.")
    p1 = float(param1)
    p2 = float(param2)

    if isinstance(sample_size, bool) or not isinstance(sample_size, (int, np.integer)) or int(sample_size) < 2:
        raise ValueError("sample_size must be an integer >= 2.")
    if isinstance(num_samples, bool) or not isinstance(num_samples, (int, np.integer)) or int(num_samples) < 10:
        raise ValueError("num_samples must be an integer >= 10.")
    n = int(sample_size)
    m = int(num_samples)

    pop_mean, pop_std, dist_desc = _theoretical_moments(distribution, p1, p2)
    theoretical_se = pop_std / math.sqrt(n)

    rng = np.random.default_rng(int(seed))
    pop_preview = _draw_population(rng, distribution, p1, p2, size=8000)
    sample_matrix = _draw_population(rng, distribution, p1, p2, size=(m, n))
    sample_means_arr = np.mean(sample_matrix, axis=1)

    emp_mean_of_means = float(np.mean(sample_means_arr))
    emp_se = float(np.std(sample_means_arr, ddof=1))

    if float(np.std(sample_means_arr)) == 0.0:
        normality_skewness = 0.0
    else:
        skew_raw = float(stats.skew(sample_means_arr, bias=True))
        normality_skewness = 0.0 if not math.isfinite(skew_raw) else skew_raw

    # Population histogram
    pop_densities, pop_edges = np.histogram(pop_preview, bins=24, density=True)
    pop_hist: list[dict[str, Any]] = [
        {
            "bin": f"{float(pop_edges[i]):.2f}–{float(pop_edges[i + 1]):.2f}",
            "bin_start": float(pop_edges[i]),
            "bin_end": float(pop_edges[i + 1]),
            "density": float(pop_densities[i]),
        }
        for i in range(len(pop_densities))
    ]

    # Sampling distribution histogram with theoretical normal curve overlay
    num_samp_bins = min(28, max(10, int(math.ceil(math.log2(m) + 4))))
    samp_densities, samp_edges = np.histogram(sample_means_arr, bins=num_samp_bins, density=True)
    norm_dist = stats.norm(loc=pop_mean, scale=theoretical_se)
    samp_hist: list[dict[str, Any]] = []
    for i in range(len(samp_densities)):
        start = float(samp_edges[i])
        end = float(samp_edges[i + 1])
        center = 0.5 * (start + end)
        samp_hist.append(
            {
                "bin": f"{start:.2f}–{end:.2f}",
                "bin_start": start,
                "bin_end": end,
                "empirical_density": float(samp_densities[i]),
                "normal_approx_density": float(norm_dist.pdf(center)),
            }
        )

    proofs = [
        build_proof(
            title="Population Parameters",
            formula="μ = E[X],   σ = √Var(X)",
            inputs={"distribution": dist_desc, "param1": p1, "param2": p2},
            substitution=f"{dist_desc}",
            result=f"μ = {fmt(pop_mean)},   σ = {fmt(pop_std)}",
            interpretation=f"The underlying {distribution} population has theoretical mean {fmt(pop_mean)} and standard deviation {fmt(pop_std)}.",
        ),
        build_proof(
            title="Central Limit Theorem Standard Error",
            formula="σ_x̄ = σ / √n",
            inputs={"sigma": pop_std, "n": n},
            substitution=f"σ_x̄ = {fmt(pop_std)} / √{n}",
            result=f"Theoretical SE = {fmt(theoretical_se)}   (Empirical SE = {fmt(emp_se)})",
            interpretation=(
                f"As sample size n = {n} increases, the spread of sample means shrinks by 1/√{n}. "
                f"Empirical SE across {m} samples ({fmt(emp_se)}) closely tracks theoretical SE ({fmt(theoretical_se)})."
            ),
        ),
        build_proof(
            title="Sampling Distribution Convergence to Normality",
            formula="X̄ ~approx N(μ, σ² / n)",
            inputs={"mu": pop_mean, "theoretical_se": theoretical_se, "num_samples": m, "skewness": normality_skewness},
            substitution=f"X̄ ~approx N({fmt(pop_mean)}, {fmt(theoretical_se)}²)",
            result=f"Mean(X̄) = {fmt(emp_mean_of_means)},   Skewness(X̄) = {fmt(normality_skewness)}",
            interpretation=(
                f"Even when the parent population is non-normal, the distribution of {m} sample means "
                f"(skewness = {fmt(normality_skewness)}) converges toward a bell curve centered at {fmt(pop_mean)}."
            ),
        ),
    ]

    return sanitize_value(
        {
            "distribution": distribution,
            "sample_size": n,
            "num_samples": m,
            "population_mean": pop_mean,
            "population_std": pop_std,
            "theoretical_se": theoretical_se,
            "empirical_mean_of_means": emp_mean_of_means,
            "empirical_se": emp_se,
            "sample_means": sample_means_arr.tolist(),
            "population_histogram": pop_hist,
            "sampling_histogram": samp_hist,
            "normality_skewness": normality_skewness,
            "proofs": proofs,
        }
    )
