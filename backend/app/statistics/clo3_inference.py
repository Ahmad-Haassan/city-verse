from __future__ import annotations

import math
from typing import Any, Dict, List

import numpy as np
from scipy import stats

from .clo1_descriptive import _validate_numeric_list
from .proofs import build_proof, fmt, sanitize_value


def _symmetric_curve(
    dist: Any,
    stat: float,
    crit_low: float | None,
    crit_high: float | None,
    alternative: str,
    points: int = 161,
) -> list[dict[str, Any]]:
    bound = max(4.2, abs(stat) + 0.8)
    if crit_low is not None:
        bound = max(bound, abs(crit_low) + 0.8)
    if crit_high is not None:
        bound = max(bound, abs(crit_high) + 0.8)
    bound = min(bound, 12.0)

    xs = np.linspace(-bound, bound, points)
    curve = []
    for xv in xs:
        x_f = float(xv)
        if alternative == "two-sided":
            is_rej = bool((crit_low is not None and x_f <= crit_low) or (crit_high is not None and x_f >= crit_high))
        elif alternative == "less":
            is_rej = bool(crit_low is not None and x_f <= crit_low)
        else:
            is_rej = bool(crit_high is not None and x_f >= crit_high)
        curve.append({"x": x_f, "pdf": float(dist.pdf(x_f)), "is_rejection": is_rej})
    return curve


def _p_value_symmetric(dist: Any, stat: float, alternative: str) -> float:
    if alternative == "less":
        return float(dist.cdf(stat))
    if alternative == "greater":
        return float(dist.sf(stat))
    return float(min(1.0, 2.0 * dist.sf(abs(stat))))


def _critical_symmetric(dist: Any, alpha: float, alternative: str) -> tuple[list[float], float | None, float | None]:
    if alternative == "two-sided":
        crit = float(dist.isf(alpha / 2.0))
        return [-crit, crit], -crit, crit
    if alternative == "less":
        crit = float(dist.ppf(alpha))
        return [crit], crit, None
    crit = float(dist.isf(alpha))
    return [crit], None, crit


def _run_z_test(
    arr: np.ndarray,
    alpha: float,
    alternative: str,
    mu0: float,
    pop_std: float | None,
) -> dict[str, Any]:
    if pop_std is None or isinstance(pop_std, bool) or not math.isfinite(float(pop_std)) or float(pop_std) <= 0.0:
        raise ValueError("pop_std must be provided and strictly > 0 for z_test.")
    sigma = float(pop_std)
    n = len(arr)
    mean = float(np.mean(arr))
    se = sigma / math.sqrt(n)
    z_stat = (mean - mu0) / se

    dist = stats.norm(0.0, 1.0)
    p_val = _p_value_symmetric(dist, z_stat, alternative)
    crits, crit_low, crit_high = _critical_symmetric(dist, alpha, alternative)

    z_ci = float(dist.isf(alpha / 2.0))
    ci_low = mean - z_ci * se
    ci_high = mean + z_ci * se

    reject_null = bool(p_val < alpha)
    decision = "Reject H0" if reject_null else "Fail to Reject H0"
    alt_sym = {"two-sided": "≠", "less": "<", "greater": ">"}[alternative]

    conclusion = (
        f"At α = {alpha:.4g}, we {decision.lower()} (z = {fmt(z_stat)}, p = {fmt(p_val)}). "
        f"{'There is statistically significant evidence' if reject_null else 'There is insufficient evidence'} "
        f"that the population mean differs from {fmt(mu0)} ({alt_sym}). Assumes independent observations with known σ = {fmt(sigma)} "
        "and approximate normality of the sample mean (by CLT or population normality)."
    )

    proofs = [
        build_proof(
            title="One-Sample Z-Test Statistic",
            formula="z = (x̄ - μ₀) / (σ / √n)",
            inputs={"x_bar": mean, "mu_0": mu0, "sigma": sigma, "n": n, "SE": se},
            substitution=f"z = ({fmt(mean)} - {fmt(mu0)}) / ({fmt(sigma)} / √{n}) = {fmt(mean - mu0)} / {fmt(se)}",
            result=f"z = {fmt(z_stat)},   p-value = {fmt(p_val)}",
            interpretation=f"Decision: {decision} at α = {alpha}. Critical value(s): {[round(c, 4) for c in crits]}.",
        ),
        build_proof(
            title=f"{(1 - alpha) * 100:.1f}% Z Confidence Interval",
            formula="x̄ ± z_(α/2) · (σ / √n)",
            inputs={"x_bar": mean, "z_crit": z_ci, "SE": se},
            substitution=f"{fmt(mean)} ± {fmt(z_ci)} × {fmt(se)}",
            result=f"[{fmt(ci_low)}, {fmt(ci_high)}]",
            interpretation=f"We are {(1 - alpha) * 100:.1f}% confident the true population mean lies between {fmt(ci_low)} and {fmt(ci_high)}.",
        ),
    ]

    return {
        "test_name": "One-Sample Z-Test",
        "null_hypothesis": f"H₀: μ = {fmt(mu0)}",
        "alternative_hypothesis": f"H₁: μ {alt_sym} {fmt(mu0)}",
        "test_statistic": z_stat,
        "p_value": p_val,
        "critical_values": crits,
        "alpha": alpha,
        "reject_null": reject_null,
        "decision": decision,
        "conclusion": conclusion,
        "confidence_interval": {"low": ci_low, "high": ci_high, "level": 1.0 - alpha},
        "curve_data": _symmetric_curve(dist, z_stat, crit_low, crit_high, alternative),
        "sample_summary": {"n": n, "mean": mean, "pop_std": sigma, "se": se},
        "proofs": proofs,
    }


def _run_t_test(
    arr1: np.ndarray,
    arr2: np.ndarray | None,
    alpha: float,
    alternative: str,
    mu0: float,
) -> dict[str, Any]:
    alt_sym = {"two-sided": "≠", "less": "<", "greater": ">"}[alternative]

    if arr2 is None:
        n = len(arr1)
        mean = float(np.mean(arr1))
        s = float(np.std(arr1, ddof=1))
        if s <= 0.0:
            raise ValueError("Sample standard deviation is zero; cannot compute one-sample t-statistic.")
        df = float(n - 1)
        se = s / math.sqrt(n)
        t_stat = (mean - mu0) / se
        dist = stats.t(df=df)
        p_val = _p_value_symmetric(dist, t_stat, alternative)
        crits, crit_low, crit_high = _critical_symmetric(dist, alpha, alternative)

        t_ci = float(dist.isf(alpha / 2.0))
        ci_low = mean - t_ci * se
        ci_high = mean + t_ci * se

        reject_null = bool(p_val < alpha)
        decision = "Reject H0" if reject_null else "Fail to Reject H0"

        conclusion = (
            f"At α = {alpha:.4g}, we {decision.lower()} (t({n - 1}) = {fmt(t_stat)}, p = {fmt(p_val)}). "
            f"{'There is statistically significant evidence' if reject_null else 'There is insufficient evidence'} "
            f"that the population mean {alt_sym} {fmt(mu0)}. Assumes independent observations and approximate normality (or sufficient n)."
        )

        proofs = [
            build_proof(
                title="One-Sample Student's t-Test",
                formula="t = (x̄ - μ₀) / (s / √n),   df = n - 1",
                inputs={"x_bar": mean, "mu_0": mu0, "s": s, "n": n, "df": n - 1, "SE": se},
                substitution=f"t = ({fmt(mean)} - {fmt(mu0)}) / ({fmt(s)} / √{n})",
                result=f"t = {fmt(t_stat)},   p-value = {fmt(p_val)}",
                interpretation=f"Decision: {decision} with df = {n - 1}. Critical value(s): {[round(c, 4) for c in crits]}.",
            ),
            build_proof(
                title=f"{(1 - alpha) * 100:.1f}% t Confidence Interval",
                formula="x̄ ± t_(α/2, n-1) · (s / √n)",
                inputs={"x_bar": mean, "t_crit": t_ci, "SE": se, "df": n - 1},
                substitution=f"{fmt(mean)} ± {fmt(t_ci)} × {fmt(se)}",
                result=f"[{fmt(ci_low)}, {fmt(ci_high)}]",
                interpretation=f"The {(1 - alpha) * 100:.1f}% confidence interval for μ is [{fmt(ci_low)}, {fmt(ci_high)}].",
            ),
        ]

        return {
            "test_name": "One-Sample t-Test",
            "null_hypothesis": f"H₀: μ = {fmt(mu0)}",
            "alternative_hypothesis": f"H₁: μ {alt_sym} {fmt(mu0)}",
            "test_statistic": t_stat,
            "p_value": p_val,
            "degrees_of_freedom": df,
            "critical_values": crits,
            "alpha": alpha,
            "reject_null": reject_null,
            "decision": decision,
            "conclusion": conclusion,
            "confidence_interval": {"low": ci_low, "high": ci_high, "level": 1.0 - alpha},
            "curve_data": _symmetric_curve(dist, t_stat, crit_low, crit_high, alternative),
            "sample_summary": {"n": n, "mean": mean, "sample_std": s, "se": se},
            "proofs": proofs,
        }

    # Two-sample Welch's t-test
    n1, n2 = len(arr1), len(arr2)
    m1, m2 = float(np.mean(arr1)), float(np.mean(arr2))
    v1, v2 = float(np.var(arr1, ddof=1)), float(np.var(arr2, ddof=1))
    if v1 <= 0.0 and v2 <= 0.0:
        raise ValueError("Both groups have zero variance; cannot compute two-sample t-statistic.")

    se1, se2 = v1 / n1, v2 / n2
    se = math.sqrt(se1 + se2)
    df = ((se1 + se2) ** 2) / ((se1 ** 2) / (n1 - 1) + (se2 ** 2) / (n2 - 1))
    diff = m1 - m2
    t_stat = (diff - mu0) / se

    dist = stats.t(df=df)
    p_val = _p_value_symmetric(dist, t_stat, alternative)
    crits, crit_low, crit_high = _critical_symmetric(dist, alpha, alternative)

    t_ci = float(dist.isf(alpha / 2.0))
    ci_low = diff - t_ci * se
    ci_high = diff + t_ci * se

    reject_null = bool(p_val < alpha)
    decision = "Reject H0" if reject_null else "Fail to Reject H0"

    conclusion = (
        f"At α = {alpha:.4g}, we {decision.lower()} (Welch's t({fmt(df, 2)}) = {fmt(t_stat)}, p = {fmt(p_val)}). "
        f"{'There is statistically significant evidence' if reject_null else 'There is insufficient evidence'} "
        f"that μ₁ - μ₂ {alt_sym} {fmt(mu0)}. Assumes independent samples without requiring equal variances."
    )

    proofs = [
        build_proof(
            title="Two-Sample Welch's t-Test",
            formula="t = [(x̄₁ - x̄₂) - Δ₀] / √(s₁²/n₁ + s₂²/n₂)",
            inputs={"mean1": m1, "mean2": m2, "var1": v1, "var2": v2, "n1": n1, "n2": n2, "df": df, "SE": se},
            substitution=f"t = ({fmt(diff)} - {fmt(mu0)}) / {fmt(se)}",
            result=f"t = {fmt(t_stat)},   df = {fmt(df, 2)},   p-value = {fmt(p_val)}",
            interpretation=f"Decision: {decision}. Estimated mean difference (x̄₁ - x̄₂) is {fmt(diff)}.",
        ),
        build_proof(
            title=f"{(1 - alpha) * 100:.1f}% CI for Difference of Means",
            formula="(x̄₁ - x̄₂) ± t_(α/2, df) · SE",
            inputs={"diff": diff, "t_crit": t_ci, "SE": se, "df": df},
            substitution=f"{fmt(diff)} ± {fmt(t_ci)} × {fmt(se)}",
            result=f"[{fmt(ci_low)}, {fmt(ci_high)}]",
            interpretation=f"We are {(1 - alpha) * 100:.1f}% confident (μ₁ - μ₂) lies in [{fmt(ci_low)}, {fmt(ci_high)}].",
        ),
    ]

    return {
        "test_name": "Two-Sample Welch's t-Test",
        "null_hypothesis": f"H₀: μ₁ - μ₂ = {fmt(mu0)}",
        "alternative_hypothesis": f"H₁: μ₁ - μ₂ {alt_sym} {fmt(mu0)}",
        "test_statistic": t_stat,
        "p_value": p_val,
        "degrees_of_freedom": df,
        "critical_values": crits,
        "alpha": alpha,
        "reject_null": reject_null,
        "decision": decision,
        "conclusion": conclusion,
        "confidence_interval": {"low": ci_low, "high": ci_high, "level": 1.0 - alpha},
        "curve_data": _symmetric_curve(dist, t_stat, crit_low, crit_high, alternative),
        "sample_summary": {"n1": n1, "n2": n2, "mean1": m1, "mean2": m2, "diff": diff, "se": se},
        "proofs": proofs,
    }


def _run_chi_square(
    observed_counts: list[float] | None,
    expected_counts: list[float] | None,
    alpha: float,
) -> dict[str, Any]:
    obs = _validate_numeric_list(observed_counts or [], name="observed_counts")
    if len(obs) < 2:
        raise ValueError("observed_counts must contain at least 2 categories.")
    if np.any(obs < 0.0):
        raise ValueError("observed_counts cannot contain negative values.")
    total_obs = float(np.sum(obs))
    if total_obs <= 0.0:
        raise ValueError("Sum of observed_counts must be strictly positive.")

    if expected_counts is None:
        exp = np.full(len(obs), total_obs / len(obs), dtype=np.float64)
    else:
        exp = _validate_numeric_list(expected_counts, name="expected_counts")
        if len(exp) != len(obs):
            raise ValueError("expected_counts must have the same length as observed_counts.")
        if np.any(exp <= 0.0):
            raise ValueError("All expected_counts must be strictly > 0 (division by zero guard).")
        total_exp = float(np.sum(exp))
        if abs(total_obs - total_exp) > 1e-4 * total_obs:
            raise ValueError(
                f"Sum of expected_counts ({total_exp:.4f}) must match sum of observed_counts ({total_obs:.4f})."
            )
        exp = exp * (total_obs / total_exp)

    k = len(obs)
    df = k - 1
    chi2_stat = float(np.sum(((obs - exp) ** 2) / exp))
    dist = stats.chi2(df=df)
    p_val = float(dist.sf(chi2_stat))
    crit = float(dist.isf(alpha))

    reject_null = bool(p_val < alpha)
    decision = "Reject H0" if reject_null else "Fail to Reject H0"

    min_exp = float(np.min(exp))
    assumption_note = (
        "All expected cell counts ≥ 5 (Cochran's guideline satisfied)."
        if min_exp >= 5.0
        else f"Caution: minimum expected count is {fmt(min_exp, 2)} (< 5); chi-square approximation may be inaccurate."
    )

    conclusion = (
        f"At α = {alpha:.4g}, we {decision.lower()} (χ²({df}) = {fmt(chi2_stat)}, p = {fmt(p_val)}). "
        f"{'Observed category frequencies deviate significantly from expected proportions.' if reject_null else 'Observed frequencies do not deviate significantly from expected proportions.'} "
        f"{assumption_note}"
    )

    max_x = max(crit * 1.6, chi2_stat * 1.2, df + 4.0 * math.sqrt(2.0 * df), 6.0)
    xs = np.linspace(0.02, max_x, 160)
    curve_data = [
        {"x": float(xv), "pdf": float(dist.pdf(xv)), "is_rejection": bool(float(xv) >= crit)}
        for xv in xs
    ]

    terms_sub = " + ".join(
        f"({fmt(o, 2)} - {fmt(e, 2)})²/{fmt(e, 2)}" for o, e in zip(obs[:4], exp[:4])
    )
    if k > 4:
        terms_sub += " + ..."

    proofs = [
        build_proof(
            title="Chi-Square Goodness-of-Fit Statistic",
            formula="χ² = Σ [(Oᵢ - Eᵢ)² / Eᵢ],   df = k - 1",
            inputs={"observed": obs.tolist(), "expected": exp.tolist(), "k": k, "df": df},
            substitution=f"χ² = {terms_sub}",
            result=f"χ² = {fmt(chi2_stat)},   p-value = {fmt(p_val)}   (χ²_crit = {fmt(crit)})",
            interpretation=f"Decision: {decision}. {assumption_note}",
        )
    ]

    return {
        "test_name": "Chi-Square Goodness-of-Fit Test",
        "null_hypothesis": "H₀: Observed frequencies match the expected distribution",
        "alternative_hypothesis": "H₁: At least one category frequency differs from expected",
        "test_statistic": chi2_stat,
        "p_value": p_val,
        "degrees_of_freedom": df,
        "critical_values": [crit],
        "alpha": alpha,
        "reject_null": reject_null,
        "decision": decision,
        "conclusion": conclusion,
        "confidence_interval": None,
        "curve_data": curve_data,
        "proofs": proofs,
    }


def _run_f_test(
    arr1: np.ndarray,
    arr2: np.ndarray,
    alpha: float,
    alternative: str,
) -> dict[str, Any]:
    n1, n2 = len(arr1), len(arr2)
    var1 = float(np.var(arr1, ddof=1))
    var2 = float(np.var(arr2, ddof=1))
    if var1 <= 0.0 or var2 <= 0.0:
        raise ValueError("Both groups must have strictly positive variance for F-test.")

    dfn = n1 - 1
    dfd = n2 - 1
    f_stat = var1 / var2
    dist = stats.f(dfn, dfd)

    if alternative == "greater":
        p_val = float(dist.sf(f_stat))
        crits = [float(dist.isf(alpha))]
        crit_low, crit_high = None, crits[0]
    elif alternative == "less":
        p_val = float(dist.cdf(f_stat))
        crits = [float(dist.ppf(alpha))]
        crit_low, crit_high = crits[0], None
    else:
        p_val = float(min(1.0, 2.0 * min(dist.cdf(f_stat), dist.sf(f_stat))))
        crit_low = float(dist.ppf(alpha / 2.0))
        crit_high = float(dist.isf(alpha / 2.0))
        crits = [crit_low, crit_high]

    ci_low = f_stat / float(dist.isf(alpha / 2.0))
    ci_high = f_stat / float(dist.ppf(alpha / 2.0))

    reject_null = bool(p_val < alpha)
    decision = "Reject H0" if reject_null else "Fail to Reject H0"
    alt_sym = {"two-sided": "≠", "less": "<", "greater": ">"}[alternative]

    conclusion = (
        f"At α = {alpha:.4g}, we {decision.lower()} (F({dfn}, {dfd}) = {fmt(f_stat)}, p = {fmt(p_val)}). "
        f"{'There is statistically significant evidence of unequal variances.' if reject_null else 'There is insufficient evidence that the two population variances differ.'} "
        "Note: The classical F-test is sensitive to departures from normality."
    )

    max_x = max(f_stat * 1.3, (crit_high or 3.0) * 1.4, 4.5)
    xs = np.linspace(0.02, max_x, 160)
    curve_data = []
    for xv in xs:
        x_f = float(xv)
        if alternative == "two-sided":
            is_rej = bool(x_f <= crit_low or x_f >= crit_high)
        elif alternative == "less":
            is_rej = bool(x_f <= crit_low)
        else:
            is_rej = bool(x_f >= crit_high)
        curve_data.append({"x": x_f, "pdf": float(dist.pdf(x_f)), "is_rejection": is_rej})

    proofs = [
        build_proof(
            title="F-Test for Equality of Two Variances",
            formula="F = s₁² / s₂²,   df₁ = n₁ - 1,   df₂ = n₂ - 1",
            inputs={"s1_sq": var1, "s2_sq": var2, "dfn": dfn, "dfd": dfd},
            substitution=f"F = {fmt(var1)} / {fmt(var2)}",
            result=f"F = {fmt(f_stat)},   p-value = {fmt(p_val)}",
            interpretation=f"Decision: {decision}. Critical value(s): {[round(c, 4) for c in crits]}.",
        ),
        build_proof(
            title=f"{(1 - alpha) * 100:.1f}% CI for Variance Ratio (σ₁² / σ₂²)",
            formula="[F / F_(1-α/2, df₁, df₂),   F / F_(α/2, df₁, df₂)]",
            inputs={"F": f_stat, "dfn": dfn, "dfd": dfd},
            substitution=f"[{fmt(f_stat)} / {fmt(dist.isf(alpha / 2.0))},  {fmt(f_stat)} / {fmt(dist.ppf(alpha / 2.0))}]",
            result=f"[{fmt(ci_low)}, {fmt(ci_high)}]",
            interpretation=f"The {(1 - alpha) * 100:.1f}% CI for σ₁² / σ₂² is [{fmt(ci_low)}, {fmt(ci_high)}].",
        ),
    ]

    return {
        "test_name": "Two-Sample F-Test for Variances",
        "null_hypothesis": "H₀: σ₁² = σ₂²",
        "alternative_hypothesis": f"H₁: σ₁² {alt_sym} σ₂²",
        "test_statistic": f_stat,
        "p_value": p_val,
        "degrees_of_freedom": [dfn, dfd],
        "critical_values": crits,
        "alpha": alpha,
        "reject_null": reject_null,
        "decision": decision,
        "conclusion": conclusion,
        "confidence_interval": {"low": ci_low, "high": ci_high, "level": 1.0 - alpha},
        "curve_data": curve_data,
        "sample_summary": {"n1": n1, "n2": n2, "var1": var1, "var2": var2},
        "proofs": proofs,
    }


def _run_correlation_regression(
    x_arr: np.ndarray,
    y_arr: np.ndarray,
    alpha: float,
    alternative: str,
) -> dict[str, Any]:
    if len(x_arr) != len(y_arr):
        raise ValueError(f"values (len={len(x_arr)}) and values2 (len={len(y_arr)}) must have equal length.")
    n = len(x_arr)
    if n < 3:
        raise ValueError("correlation_regression requires at least 3 paired observations (df = n - 2 >= 1).")

    std_x = float(np.std(x_arr, ddof=1))
    std_y = float(np.std(y_arr, ddof=1))
    if std_x <= 0.0 or std_y <= 0.0:
        raise ValueError("Both X and Y must have non-zero variance for correlation and regression.")

    res = stats.linregress(x_arr, y_arr)
    slope = float(res.slope)
    intercept = float(res.intercept)
    r = float(res.rvalue)
    r_squared = r ** 2
    stderr_slope = float(res.stderr)
    df = n - 2

    one_minus_r2 = max(0.0, 1.0 - r_squared)
    if one_minus_r2 <= 1e-15:
        t_stat = math.copysign(1e6, r)
        if alternative == "two-sided":
            p_val = 0.0
        elif alternative == "greater":
            p_val = 0.0 if r > 0 else 1.0
        else:
            p_val = 0.0 if r < 0 else 1.0
    else:
        t_stat = r * math.sqrt(df / one_minus_r2)
        dist = stats.t(df=df)
        p_val = _p_value_symmetric(dist, t_stat, alternative)

    dist = stats.t(df=df)
    crits, crit_low, crit_high = _critical_symmetric(dist, alpha, alternative)

    t_ci = float(dist.isf(alpha / 2.0))
    ci_low = slope - t_ci * stderr_slope
    ci_high = slope + t_ci * stderr_slope

    reject_null = bool(p_val < alpha)
    decision = "Reject H0" if reject_null else "Fail to Reject H0"
    alt_sym = {"two-sided": "≠", "less": "<", "greater": ">"}[alternative]

    scatter_points = [
        {"x": float(xi), "y": float(yi), "fitted": float(slope * xi + intercept)}
        for xi, yi in zip(x_arr, y_arr)
    ]

    strength = "strong" if abs(r) >= 0.7 else ("moderate" if abs(r) >= 0.4 else "weak")
    direction = "positive" if r >= 0 else "negative"
    conclusion = (
        f"At α = {alpha:.4g}, we {decision.lower()} (t({df}) = {fmt(t_stat)}, p = {fmt(p_val)}). "
        f"Pearson correlation r = {fmt(r)} indicates a {strength} {direction} linear association, with R² = {fmt(r_squared * 100, 2)}% "
        "of variance in Y explained by X. Assumes linearity, homoscedasticity, and independent normal residuals."
    )

    mean_x = float(np.mean(x_arr))
    mean_y = float(np.mean(y_arr))
    proofs = [
        build_proof(
            title="Pearson Correlation & Significance Test",
            formula="r = Σ(xᵢ - x̄)(yᵢ - ȳ) / [(n-1)sₓsᵧ],   t = r·√((n-2)/(1-r²))",
            inputs={"n": n, "r": r, "r_squared": r_squared, "df": df},
            substitution=f"t = {fmt(r)} × √({df} / (1 - {fmt(r_squared)}))",
            result=f"r = {fmt(r)},   R² = {fmt(r_squared)},   t = {fmt(t_stat)},   p = {fmt(p_val)}",
            interpretation=f"Decision: {decision} for H₀: ρ = 0 vs H₁: ρ {alt_sym} 0.",
        ),
        build_proof(
            title="Ordinary Least Squares (OLS) Regression Line",
            formula="ŷ = b₁x + b₀,   b₁ = r·(sᵧ / sₓ),   b₀ = ȳ - b₁x̄",
            inputs={"x_bar": mean_x, "y_bar": mean_y, "s_x": std_x, "s_y": std_y, "slope": slope, "intercept": intercept},
            substitution=f"b₁ = {fmt(r)} × ({fmt(std_y)} / {fmt(std_x)}),   b₀ = {fmt(mean_y)} - ({fmt(slope)} × {fmt(mean_x)})",
            result=f"ŷ = {fmt(slope)}x + ({fmt(intercept)}),   {(1 - alpha) * 100:.1f}% Slope CI: [{fmt(ci_low)}, {fmt(ci_high)}]",
            interpretation=f"Each 1-unit increase in X is associated with an average change of {fmt(slope)} units in Y.",
        ),
    ]

    return {
        "test_name": "Pearson Correlation & Linear Regression",
        "null_hypothesis": "H₀: ρ = 0 (β₁ = 0)",
        "alternative_hypothesis": f"H₁: ρ {alt_sym} 0 (β₁ {alt_sym} 0)",
        "test_statistic": t_stat,
        "p_value": p_val,
        "degrees_of_freedom": df,
        "critical_values": crits,
        "alpha": alpha,
        "reject_null": reject_null,
        "decision": decision,
        "conclusion": conclusion,
        "confidence_interval": {"low": ci_low, "high": ci_high, "level": 1.0 - alpha},
        "r": r,
        "r_squared": r_squared,
        "slope": slope,
        "intercept": intercept,
        "slope_stderr": stderr_slope,
        "scatter_points": scatter_points,
        "curve_data": _symmetric_curve(dist, min(max(t_stat, -12.0), 12.0), crit_low, crit_high, alternative),
        "proofs": proofs,
    }


def _run_confidence_interval(
    arr: np.ndarray,
    alpha: float,
    mu0: float,
    pop_std: float | None,
) -> dict[str, Any]:
    n = len(arr)
    mean = float(np.mean(arr))
    level = 1.0 - alpha

    if pop_std is not None:
        if isinstance(pop_std, bool) or not math.isfinite(float(pop_std)) or float(pop_std) <= 0.0:
            raise ValueError("pop_std must be strictly > 0 when provided.")
        sigma = float(pop_std)
        se = sigma / math.sqrt(n)
        dist = stats.norm(0.0, 1.0)
        crit = float(dist.isf(alpha / 2.0))
        stat = (mean - mu0) / se
        p_val = float(min(1.0, 2.0 * dist.sf(abs(stat))))
        method_label = "Z-Interval (Known σ)"
        formula = "x̄ ± z_(α/2) · (σ / √n)"
        sub_str = f"{fmt(mean)} ± {fmt(crit)} × ({fmt(sigma)} / √{n})"
    else:
        s = float(np.std(arr, ddof=1))
        se = s / math.sqrt(n)
        dist = stats.t(df=n - 1)
        crit = float(dist.isf(alpha / 2.0))
        if se == 0.0:
            stat = 0.0 if mean == mu0 else math.copysign(1e6, mean - mu0)
            p_val = 1.0 if mean == mu0 else 0.0
        else:
            stat = (mean - mu0) / se
            p_val = float(min(1.0, 2.0 * dist.sf(abs(stat))))
        method_label = f"t-Interval (df = {n - 1})"
        formula = "x̄ ± t_(α/2, n-1) · (s / √n)"
        sub_str = f"{fmt(mean)} ± {fmt(crit)} × ({fmt(s)} / √{n})"

    margin = crit * se
    ci_low = mean - margin
    ci_high = mean + margin
    reject_null = bool(p_val < alpha)
    decision = "Reject H0" if reject_null else "Fail to Reject H0"

    conclusion = (
        f"The {level * 100:.1f}% confidence interval for the population mean is [{fmt(ci_low)}, {fmt(ci_high)}] "
        f"(margin of error = ±{fmt(margin)}). Since {fmt(mu0)} is "
        f"{'outside' if (mu0 < ci_low or mu0 > ci_high) else 'inside'} this interval, at α = {alpha:.4g} we {decision.lower()} H₀: μ = {fmt(mu0)}."
    )

    proofs = [
        build_proof(
            title=f"{level * 100:.1f}% Confidence Interval ({method_label})",
            formula=formula,
            inputs={"n": n, "mean": mean, "se": se, "critical_value": crit, "margin_of_error": margin},
            substitution=sub_str,
            result=f"[{fmt(ci_low)}, {fmt(ci_high)}]  (MOE = ±{fmt(margin)})",
            interpretation=conclusion,
        )
    ]

    return {
        "test_name": f"Confidence Interval ({method_label})",
        "null_hypothesis": f"H₀: μ = {fmt(mu0)}",
        "alternative_hypothesis": f"H₁: μ ≠ {fmt(mu0)}",
        "test_statistic": stat,
        "p_value": p_val,
        "critical_values": [-crit, crit],
        "alpha": alpha,
        "reject_null": reject_null,
        "decision": decision,
        "conclusion": conclusion,
        "confidence_interval": {"low": ci_low, "high": ci_high, "level": level},
        "margin_of_error": margin,
        "curve_data": _symmetric_curve(dist, min(max(stat, -12.0), 12.0), -crit, crit, "two-sided"),
        "sample_summary": {"n": n, "mean": mean, "se": se},
        "proofs": proofs,
    }


def compute_clo3(
    test_type: str,
    alpha: float = 0.05,
    alternative: str = "two-sided",
    values: list[float] | None = None,
    values2: list[float] | None = None,
    hypothesized_mean: float = 0.0,
    pop_std: float | None = None,
    observed_counts: list[float] | None = None,
    expected_counts: list[float] | None = None,
) -> dict[str, Any]:
    """Compute CLO-3 inferential hypothesis tests, confidence intervals, regression, and 5-part proofs."""
    if isinstance(alpha, bool) or not isinstance(alpha, (int, float, np.number)):
        raise ValueError("alpha must be a finite number in (0, 0.5).")
    alpha_f = float(alpha)
    if not math.isfinite(alpha_f) or alpha_f <= 0.0 or alpha_f >= 0.5:
        raise ValueError(f"alpha must satisfy 0 < alpha < 0.5, got {alpha}.")

    if alternative not in ("two-sided", "less", "greater"):
        raise ValueError(f"alternative must be 'two-sided', 'less', or 'greater', got '{alternative}'.")

    if isinstance(hypothesized_mean, bool) or not isinstance(hypothesized_mean, (int, float, np.number)):
        raise ValueError("hypothesized_mean must be numeric.")
    mu0 = float(hypothesized_mean)
    if not math.isfinite(mu0):
        raise ValueError("hypothesized_mean must be finite.")

    if test_type == "z_test":
        arr = _validate_numeric_list(values or [], name="values")
        if len(arr) < 2:
            raise ValueError("values must contain at least 2 observations for z_test.")
        result = _run_z_test(arr, alpha_f, alternative, mu0, pop_std)
    elif test_type == "t_test":
        arr1 = _validate_numeric_list(values or [], name="values")
        if len(arr1) < 2:
            raise ValueError("values must contain at least 2 observations for t_test.")
        arr2 = None
        if values2 is not None:
            arr2 = _validate_numeric_list(values2, name="values2")
            if len(arr2) < 2:
                raise ValueError("values2 must contain at least 2 observations for two-sample t_test.")
        result = _run_t_test(arr1, arr2, alpha_f, alternative, mu0)
    elif test_type == "chi_square":
        result = _run_chi_square(observed_counts, expected_counts, alpha_f)
    elif test_type == "f_test":
        arr1 = _validate_numeric_list(values or [], name="values")
        arr2 = _validate_numeric_list(values2 or [], name="values2")
        if len(arr1) < 2 or len(arr2) < 2:
            raise ValueError("Both values and values2 must contain at least 2 observations for f_test.")
        result = _run_f_test(arr1, arr2, alpha_f, alternative)
    elif test_type == "correlation_regression":
        arr1 = _validate_numeric_list(values or [], name="values")
        arr2 = _validate_numeric_list(values2 or [], name="values2")
        result = _run_correlation_regression(arr1, arr2, alpha_f, alternative)
    elif test_type == "confidence_interval":
        arr = _validate_numeric_list(values or [], name="values")
        if len(arr) < 2:
            raise ValueError("values must contain at least 2 observations for confidence_interval.")
        result = _run_confidence_interval(arr, alpha_f, mu0, pop_std)
    else:
        raise ValueError(
            f"Unsupported test_type '{test_type}'. Must be one of: "
            "z_test, t_test, chi_square, f_test, correlation_regression, confidence_interval."
        )

    result["test_type"] = test_type
    return sanitize_value(result)
