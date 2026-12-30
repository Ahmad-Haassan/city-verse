from __future__ import annotations

import math
from typing import Any, Dict, List

import numpy as np
from scipy import stats

from .proofs import build_proof, fmt, sanitize_value


def _validate_prob(val: float, name: str) -> float:
    if isinstance(val, bool) or not isinstance(val, (int, float, np.number)):
        raise ValueError(f"{name} must be numeric.")
    f_val = float(val)
    if not math.isfinite(f_val) or f_val < 0.0 or f_val > 1.0:
        raise ValueError(f"{name} must be a valid probability in [0, 1], got {val}.")
    return f_val


def _validate_finite(val: float, name: str) -> float:
    if isinstance(val, bool) or not isinstance(val, (int, float, np.number)):
        raise ValueError(f"{name} must be numeric.")
    f_val = float(val)
    if not math.isfinite(f_val):
        raise ValueError(f"{name} must be finite, got {val}.")
    return f_val


def _validate_int(val: float, name: str, min_val: int = 0) -> int:
    f_val = _validate_finite(val, name)
    if abs(f_val - round(f_val)) > 1e-9:
        raise ValueError(f"{name} must be an integer, got {val}.")
    i_val = int(round(f_val))
    if i_val < min_val:
        raise ValueError(f"{name} must be >= {min_val}, got {i_val}.")
    return i_val


def _simulate_ab_events(
    rng: np.random.Generator,
    p_a: float,
    p_b: float,
    p_ab: float,
    trials: int,
) -> tuple[np.ndarray, np.ndarray]:
    """Simulate correlated events A and B by partitioning [0, 1) into 4 disjoint regions."""
    u = rng.random(trials)
    p_only_a = max(0.0, p_a - p_ab)
    c1 = p_ab
    c2 = p_ab + p_only_a  # equals p_a
    c3 = c2 + max(0.0, p_b - p_ab)
    event_a = u < c2
    event_b = (u < c1) | ((u >= c2) & (u < c3))
    return event_a, event_b


def _compute_basic(params: dict[str, float], rng: np.random.Generator, trials: int) -> dict[str, Any]:
    p_a = _validate_prob(params.get("p_a", 0.35), "p_a")
    p_b = _validate_prob(params.get("p_b", 0.45), "p_b")
    if "p_a_and_b" in params:
        p_ab = _validate_prob(params["p_a_and_b"], "p_a_and_b")
    else:
        p_ab = p_a * p_b

    if p_ab > min(p_a, p_b) + 1e-12:
        raise ValueError("p_a_and_b cannot exceed min(p_a, p_b).")
    p_ab = min(p_ab, p_a, p_b)
    p_union = p_a + p_b - p_ab
    if p_union > 1.0 + 1e-9:
        raise ValueError("Invalid probabilities: P(A) + P(B) - P(A ∩ B) cannot exceed 1.")
    p_union = min(1.0, max(0.0, p_union))

    p_not_a = 1.0 - p_a
    p_not_b = 1.0 - p_b
    are_independent = abs(p_ab - p_a * p_b) < 1e-6
    are_mutually_exclusive = abs(p_ab) < 1e-9

    ev_a, ev_b = _simulate_ab_events(rng, p_a, p_b, p_ab, trials)
    mc_p_a = float(np.mean(ev_a))
    mc_p_b = float(np.mean(ev_b))
    mc_p_ab = float(np.mean(ev_a & ev_b))
    mc_p_union = float(np.mean(ev_a | ev_b))

    proofs = [
        build_proof(
            title="Addition Rule of Probability",
            formula="P(A ∪ B) = P(A) + P(B) - P(A ∩ B)",
            inputs={"P(A)": p_a, "P(B)": p_b, "P(A ∩ B)": p_ab},
            substitution=f"P(A ∪ B) = {fmt(p_a)} + {fmt(p_b)} - {fmt(p_ab)}",
            result=f"P(A ∪ B) = {fmt(p_union)}",
            interpretation=(
                f"There is a {fmt(p_union * 100, 2)}% probability that at least one of event A or B occurs. "
                f"Events are {'independent' if are_independent else 'dependent'} and "
                f"{'mutually exclusive' if are_mutually_exclusive else 'not mutually exclusive'}."
            ),
        ),
        build_proof(
            title="Complement Rule & Monte Carlo Check",
            formula="P(A') = 1 - P(A),   P̂(A ∪ B) = count(A ∪ B) / N",
            inputs={"P(A)": p_a, "N": trials},
            substitution=f"P(A') = 1 - {fmt(p_a)},   P̂(A ∪ B) from {trials} trials",
            result=f"P(A') = {fmt(p_not_a)},   MC P̂(A ∪ B) = {fmt(mc_p_union)}",
            interpretation=(
                f"Across {trials} simulated trials, the empirical union probability ({fmt(mc_p_union)}) "
                f"closely matches the theoretical value ({fmt(p_union)})."
            ),
        ),
    ]

    return {
        "mode": "basic",
        "p_a": p_a,
        "p_b": p_b,
        "p_not_a": p_not_a,
        "p_not_b": p_not_b,
        "p_a_and_b": p_ab,
        "p_a_or_b": p_union,
        "are_independent": are_independent,
        "are_mutually_exclusive": are_mutually_exclusive,
        "monte_carlo": {
            "trials": trials,
            "p_a": mc_p_a,
            "p_b": mc_p_b,
            "p_a_and_b": mc_p_ab,
            "p_a_or_b": mc_p_union,
        },
        "proofs": proofs,
    }


def _compute_conditional(params: dict[str, float], rng: np.random.Generator, trials: int) -> dict[str, Any]:
    p_a = _validate_prob(params.get("p_a", 0.4), "p_a")
    p_b = _validate_prob(params.get("p_b", 0.5), "p_b")
    if p_a <= 0.0 or p_b <= 0.0:
        raise ValueError("p_a and p_b must both be strictly > 0 for conditional probability.")

    if "p_a_and_b" in params:
        p_ab = _validate_prob(params["p_a_and_b"], "p_a_and_b")
    elif "p_b_given_a" in params:
        p_b_given_a_in = _validate_prob(params["p_b_given_a"], "p_b_given_a")
        p_ab = p_a * p_b_given_a_in
    else:
        p_ab = min(p_a, p_b) * 0.5

    if p_ab > min(p_a, p_b) + 1e-12:
        raise ValueError("p_a_and_b cannot exceed min(p_a, p_b).")
    p_ab = min(p_ab, p_a, p_b)
    if p_a + p_b - p_ab > 1.0 + 1e-9:
        raise ValueError("Invalid probabilities: P(A) + P(B) - P(A ∩ B) cannot exceed 1.")

    p_b_given_a = p_ab / p_a
    p_a_given_b = p_ab / p_b
    p_not_a = 1.0 - p_a
    p_not_b_given_a = 1.0 - p_b_given_a
    p_b_given_not_a = (p_b - p_ab) / p_not_a if p_not_a > 0.0 else 0.0
    p_not_b_given_not_a = 1.0 - p_b_given_not_a if p_not_a > 0.0 else 0.0

    tree = [
        {"id": "root", "label": "Start", "parent": None, "prob": 1.0, "joint_prob": 1.0},
        {"id": "A", "label": "A", "parent": "root", "prob": p_a, "joint_prob": p_a},
        {"id": "not_A", "label": "A'", "parent": "root", "prob": p_not_a, "joint_prob": p_not_a},
        {"id": "A_B", "label": "B | A", "parent": "A", "prob": p_b_given_a, "joint_prob": p_ab},
        {"id": "A_not_B", "label": "B' | A", "parent": "A", "prob": p_not_b_given_a, "joint_prob": p_a - p_ab},
        {
            "id": "not_A_B",
            "label": "B | A'",
            "parent": "not_A",
            "prob": p_b_given_not_a,
            "joint_prob": max(0.0, p_b - p_ab),
        },
        {
            "id": "not_A_not_B",
            "label": "B' | A'",
            "parent": "not_A",
            "prob": p_not_b_given_not_a,
            "joint_prob": max(0.0, 1.0 - (p_a + p_b - p_ab)),
        },
    ]

    ev_a, ev_b = _simulate_ab_events(rng, p_a, p_b, p_ab, trials)
    mc_p_b_given_a = float(np.sum(ev_a & ev_b) / np.sum(ev_a)) if np.sum(ev_a) > 0 else None
    mc_p_a_given_b = float(np.sum(ev_a & ev_b) / np.sum(ev_b)) if np.sum(ev_b) > 0 else None

    proofs = [
        build_proof(
            title="Conditional Probability P(A | B)",
            formula="P(A | B) = P(A ∩ B) / P(B)",
            inputs={"P(A ∩ B)": p_ab, "P(B)": p_b},
            substitution=f"P(A | B) = {fmt(p_ab)} / {fmt(p_b)}",
            result=f"P(A | B) = {fmt(p_a_given_b)}",
            interpretation=f"Given that event B has occurred, the updated probability of A is {fmt(p_a_given_b * 100, 2)}%.",
        ),
        build_proof(
            title="Conditional Probability P(B | A) & Simulation",
            formula="P(B | A) = P(A ∩ B) / P(A)",
            inputs={"P(A ∩ B)": p_ab, "P(A)": p_a, "trials": trials},
            substitution=f"P(B | A) = {fmt(p_ab)} / {fmt(p_a)}",
            result=f"P(B | A) = {fmt(p_b_given_a)},   MC P̂(B | A) = {fmt(mc_p_b_given_a)}",
            interpretation=f"Monte Carlo simulation across {trials} trials estimates P(B | A) ≈ {fmt(mc_p_b_given_a)} and P(A | B) ≈ {fmt(mc_p_a_given_b)}.",
        ),
    ]

    return {
        "mode": "conditional",
        "p_a": p_a,
        "p_b": p_b,
        "p_a_and_b": p_ab,
        "p_a_given_b": p_a_given_b,
        "p_b_given_a": p_b_given_a,
        "probability_tree": tree,
        "monte_carlo": {
            "trials": trials,
            "p_a_given_b": mc_p_a_given_b,
            "p_b_given_a": mc_p_b_given_a,
            "p_a_and_b": float(np.mean(ev_a & ev_b)),
        },
        "proofs": proofs,
    }


def _compute_bayes(params: dict[str, float], rng: np.random.Generator, trials: int) -> dict[str, Any]:
    p_a = _validate_prob(params.get("p_a", params.get("p_h1", 0.15)), "p_a")
    p_b_given_a = _validate_prob(params.get("p_b_given_a", params.get("p_e_given_h1", 0.90)), "p_b_given_a")
    p_b_given_not_a = _validate_prob(
        params.get("p_b_given_not_a", params.get("p_e_given_h2", 0.08)),
        "p_b_given_not_a",
    )

    p_not_a = 1.0 - p_a
    p_a_and_b = p_a * p_b_given_a
    p_not_a_and_b = p_not_a * p_b_given_not_a
    p_b = p_a_and_b + p_not_a_and_b
    if p_b <= 0.0:
        raise ValueError("Total probability P(B) = 0; Bayes' theorem cannot divide by zero.")

    p_a_given_b = p_a_and_b / p_b
    p_not_a_given_b = p_not_a_and_b / p_b

    tree = [
        {"id": "root", "label": "Prior", "parent": None, "prob": 1.0, "joint_prob": 1.0},
        {"id": "A", "label": "H₁ (A)", "parent": "root", "prob": p_a, "joint_prob": p_a},
        {"id": "not_A", "label": "H₂ (A')", "parent": "root", "prob": p_not_a, "joint_prob": p_not_a},
        {"id": "A_B", "label": "E | A", "parent": "A", "prob": p_b_given_a, "joint_prob": p_a_and_b},
        {"id": "A_not_B", "label": "E' | A", "parent": "A", "prob": 1.0 - p_b_given_a, "joint_prob": p_a * (1.0 - p_b_given_a)},
        {"id": "not_A_B", "label": "E | A'", "parent": "not_A", "prob": p_b_given_not_a, "joint_prob": p_not_a_and_b},
        {
            "id": "not_A_not_B",
            "label": "E' | A'",
            "parent": "not_A",
            "prob": 1.0 - p_b_given_not_a,
            "joint_prob": p_not_a * (1.0 - p_b_given_not_a),
        },
    ]

    ev_a = rng.random(trials) < p_a
    ev_b = np.where(ev_a, rng.random(trials) < p_b_given_a, rng.random(trials) < p_b_given_not_a)
    mc_p_b = float(np.mean(ev_b))
    mc_p_a_given_b = float(np.sum(ev_a & ev_b) / np.sum(ev_b)) if np.sum(ev_b) > 0 else None

    proofs = [
        build_proof(
            title="Law of Total Probability (Evidence Marginal)",
            formula="P(B) = P(A)·P(B|A) + P(A')·P(B|A')",
            inputs={"P(A)": p_a, "P(B|A)": p_b_given_a, "P(A')": p_not_a, "P(B|A')": p_b_given_not_a},
            substitution=f"P(B) = ({fmt(p_a)} × {fmt(p_b_given_a)}) + ({fmt(p_not_a)} × {fmt(p_b_given_not_a)})",
            result=f"P(B) = {fmt(p_b)}",
            interpretation=f"The overall likelihood of observing evidence B is {fmt(p_b * 100, 2)}%.",
        ),
        build_proof(
            title="Bayes' Theorem Posterior",
            formula="P(A | B) = [P(A)·P(B|A)] / P(B)",
            inputs={"P(A)": p_a, "P(B|A)": p_b_given_a, "P(B)": p_b},
            substitution=f"P(A | B) = {fmt(p_a_and_b)} / {fmt(p_b)}",
            result=f"P(A | B) = {fmt(p_a_given_b)}   (MC P̂(A | B) = {fmt(mc_p_a_given_b)})",
            interpretation=(
                f"After observing evidence B, the probability of hypothesis A updates from prior "
                f"{fmt(p_a * 100, 2)}% to posterior {fmt(p_a_given_b * 100, 2)}%."
            ),
        ),
    ]

    return {
        "mode": "bayes",
        "p_a": p_a,
        "p_not_a": p_not_a,
        "p_b_given_a": p_b_given_a,
        "p_b_given_not_a": p_b_given_not_a,
        "p_b": p_b,
        "p_a_given_b": p_a_given_b,
        "p_not_a_given_b": p_not_a_given_b,
        "probability_tree": tree,
        "monte_carlo": {
            "trials": trials,
            "p_b": mc_p_b,
            "p_a_given_b": mc_p_a_given_b,
        },
        "proofs": proofs,
    }


def _compute_total_prob(params: dict[str, float], rng: np.random.Generator, trials: int) -> dict[str, Any]:
    if "p_a3" in params or "p_b_given_a3" in params:
        priors = [
            _validate_prob(params.get("p_a1", 0.5), "p_a1"),
            _validate_prob(params.get("p_a2", 0.3), "p_a2"),
            _validate_prob(params.get("p_a3", 0.2), "p_a3"),
        ]
        conds = [
            _validate_prob(params.get("p_b_given_a1", 0.2), "p_b_given_a1"),
            _validate_prob(params.get("p_b_given_a2", 0.4), "p_b_given_a2"),
            _validate_prob(params.get("p_b_given_a3", 0.7), "p_b_given_a3"),
        ]
    elif "p_a1" in params and "p_a2" not in params:
        p1 = _validate_prob(params["p_a1"], "p_a1")
        priors = [p1, 1.0 - p1]
        conds = [
            _validate_prob(params.get("p_b_given_a1", 0.25), "p_b_given_a1"),
            _validate_prob(params.get("p_b_given_a2", 0.65), "p_b_given_a2"),
        ]
    elif "p_a1" in params or "p_a2" in params:
        priors = [
            _validate_prob(params.get("p_a1", 0.5), "p_a1"),
            _validate_prob(params.get("p_a2", 0.5), "p_a2"),
        ]
        conds = [
            _validate_prob(params.get("p_b_given_a1", 0.25), "p_b_given_a1"),
            _validate_prob(params.get("p_b_given_a2", 0.65), "p_b_given_a2"),
        ]
    else:
        priors = [0.5, 0.3, 0.2]
        conds = [0.15, 0.35, 0.65]

    if abs(sum(priors) - 1.0) > 1e-5:
        raise ValueError(f"Partition probabilities must sum to 1.0, got {sum(priors):.6f}.")

    joints = [p * c for p, c in zip(priors, conds)]
    p_b = sum(joints)
    posteriors = [j / p_b if p_b > 0 else 0.0 for j in joints]

    tree: list[dict[str, Any]] = [
        {"id": "root", "label": "Partition Ω", "parent": None, "prob": 1.0, "joint_prob": 1.0}
    ]
    for idx, (p_i, c_i, j_i) in enumerate(zip(priors, conds, joints), start=1):
        a_id = f"A{idx}"
        tree.append({"id": a_id, "label": f"A{idx}", "parent": "root", "prob": p_i, "joint_prob": p_i})
        tree.append({"id": f"{a_id}_B", "label": f"B | A{idx}", "parent": a_id, "prob": c_i, "joint_prob": j_i})
        tree.append(
            {
                "id": f"{a_id}_not_B",
                "label": f"B' | A{idx}",
                "parent": a_id,
                "prob": 1.0 - c_i,
                "joint_prob": p_i * (1.0 - c_i),
            }
        )

    # Monte Carlo across partitions
    cum_priors = np.cumsum(priors)
    u_part = rng.random(trials)
    part_idx = np.searchsorted(cum_priors, u_part, side="right")
    part_idx = np.clip(part_idx, 0, len(priors) - 1)
    cond_arr = np.asarray(conds, dtype=np.float64)
    ev_b = rng.random(trials) < cond_arr[part_idx]
    mc_p_b = float(np.mean(ev_b))

    terms_sub = " + ".join(f"({fmt(p_i)} × {fmt(c_i)})" for p_i, c_i in zip(priors, conds))
    proofs = [
        build_proof(
            title="Law of Total Probability",
            formula="P(B) = Σ P(Aᵢ) · P(B | Aᵢ)",
            inputs={"priors": priors, "conditionals": conds},
            substitution=f"P(B) = {terms_sub}",
            result=f"P(B) = {fmt(p_b)}   (MC P̂(B) = {fmt(mc_p_b)})",
            interpretation=(
                f"Combining all {len(priors)} mutually exclusive scenarios yields an aggregate probability "
                f"of {fmt(p_b * 100, 2)}% (Monte Carlo estimate: {fmt(mc_p_b * 100, 2)}%)."
            ),
        )
    ]

    return {
        "mode": "total_prob",
        "priors": priors,
        "conditionals": conds,
        "joint_probabilities": joints,
        "posteriors": posteriors,
        "p_b": p_b,
        "probability_tree": tree,
        "monte_carlo": {"trials": trials, "p_b": mc_p_b},
        "proofs": proofs,
    }


def _compute_perm_comb(params: dict[str, float]) -> dict[str, Any]:
    n = _validate_int(params.get("n", 10), "n", min_val=0)
    r = _validate_int(params.get("r", 3), "r", min_val=0)
    if r > n:
        raise ValueError(f"r ({r}) cannot be greater than n ({n}).")

    n_pr = int(math.perm(n, r))
    n_cr = int(math.comb(n, r))
    prob_single_comb = 1.0 / n_cr if n_cr > 0 else None
    prob_single_perm = 1.0 / n_pr if n_pr > 0 else None

    proofs = [
        build_proof(
            title="Permutations (Ordered Arrangements)",
            formula="P(n, r) = n! / (n - r)!",
            inputs={"n": n, "r": r},
            substitution=f"P({n}, {r}) = {n}! / ({n} - {r})! = {n}! / {n - r}!",
            result=f"P({n}, {r}) = {n_pr}",
            interpretation=f"There are {n_pr:,} ordered sequences of {r} items chosen from {n} distinct items.",
        ),
        build_proof(
            title="Combinations (Unordered Selections)",
            formula="C(n, r) = n! / [r! · (n - r)!]",
            inputs={"n": n, "r": r},
            substitution=f"C({n}, {r}) = {n}! / ({r}! × {n - r}!)",
            result=f"C({n}, {r}) = {n_cr}",
            interpretation=(
                f"There are {n_cr:,} unordered subsets of size {r}; selecting one specific subset at random "
                f"has probability {fmt(prob_single_comb, 6)}."
            ),
        ),
    ]

    return {
        "mode": "perm_comb",
        "n": n,
        "r": r,
        "permutations": n_pr,
        "combinations": n_cr,
        "probability_single_combination": prob_single_comb,
        "probability_single_permutation": prob_single_perm,
        "proofs": proofs,
    }


def _compute_binomial(params: dict[str, float], rng: np.random.Generator, trials: int) -> dict[str, Any]:
    n = _validate_int(params.get("n", 10), "n", min_val=1)
    p = _validate_prob(params.get("p", 0.5), "p")
    default_k = min(n, max(0, int(round(n * p))))
    k = _validate_int(params.get("k", default_k), "k", min_val=0)
    if k > n:
        raise ValueError(f"k ({k}) cannot exceed n ({n}).")

    k_upper = k
    if "k_upper" in params:
        k_upper = _validate_int(params["k_upper"], "k_upper", min_val=0)
        if k_upper > n or k_upper < k:
            raise ValueError(f"k_upper ({k_upper}) must satisfy k <= k_upper <= n.")

    dist = stats.binom(n, p)
    pmf_k = float(dist.pmf(k))
    cdf_k = float(dist.cdf(k))
    p_gt_k = float(1.0 - cdf_k)
    p_ge_k = float(1.0 - dist.cdf(k - 1)) if k > 0 else 1.0

    t_mean = float(n * p)
    t_var = float(n * p * (1.0 - p))
    t_std = float(math.sqrt(t_var))

    samples = rng.binomial(n, p, size=trials)
    emp_mean = float(np.mean(samples))
    emp_var = float(np.var(samples, ddof=1)) if trials > 1 else 0.0
    emp_std = float(math.sqrt(emp_var))
    emp_pmf_k = float(np.mean(samples == k))
    emp_cdf_k = float(np.mean(samples <= k))

    counts = np.bincount(samples, minlength=n + 1)
    pmf_cdf_data: list[dict[str, Any]] = []
    for x_i in range(n + 1):
        pmf_val = float(dist.pmf(x_i))
        cdf_val = float(dist.cdf(x_i))
        shaded = bool(k <= x_i <= k_upper) if "k_upper" in params else bool(x_i == k)
        pmf_cdf_data.append(
            {
                "x": x_i,
                "pmf": pmf_val,
                "cdf": cdf_val,
                "shaded": shaded,
                "empirical_pmf": float(counts[x_i] / trials),
            }
        )

    proofs = [
        build_proof(
            title="Binomial Probability Mass Function",
            formula="P(X = k) = C(n, k) · pᵏ · (1 - p)ⁿ⁻ᵏ",
            inputs={"n": n, "k": k, "p": p},
            substitution=f"P(X = {k}) = C({n}, {k}) · ({fmt(p)})^({k}) · ({fmt(1 - p)})^({n - k})",
            result=f"P(X = {k}) = {fmt(pmf_k)},   P(X ≤ {k}) = {fmt(cdf_k)}",
            interpretation=(
                f"In {n} independent trials with success probability {fmt(p)}, the probability of exactly {k} "
                f"successes is {fmt(pmf_k * 100, 2)}% (MC: {fmt(emp_pmf_k * 100, 2)}%)."
            ),
        ),
        build_proof(
            title="Binomial Moments & Monte Carlo Verification",
            formula="μ = np,   σ² = np(1 - p),   σ = √(np(1 - p))",
            inputs={"n": n, "p": p, "trials": trials},
            substitution=f"μ = {n}×{fmt(p)},   σ² = {n}×{fmt(p)}×{fmt(1 - p)}",
            result=f"μ = {fmt(t_mean)} (MC: {fmt(emp_mean)}),   σ = {fmt(t_std)} (MC: {fmt(emp_std)})",
            interpretation=(
                f"Monte Carlo simulation of {trials} binomial experiments reproduces the theoretical mean "
                f"({fmt(t_mean)}) and standard deviation ({fmt(t_std)})."
            ),
        ),
    ]

    return {
        "mode": "binomial",
        "n": n,
        "p": p,
        "k": k,
        "pmf_at_k": pmf_k,
        "cdf_at_k": cdf_k,
        "p_greater_than_k": p_gt_k,
        "p_ge_k": p_ge_k,
        "theoretical_mean": t_mean,
        "theoretical_variance": t_var,
        "theoretical_std": t_std,
        "pmf_cdf_data": pmf_cdf_data,
        "monte_carlo": {
            "trials": trials,
            "empirical_mean": emp_mean,
            "empirical_variance": emp_var,
            "empirical_std": emp_std,
            "empirical_pmf_at_k": emp_pmf_k,
            "empirical_cdf_at_k": emp_cdf_k,
        },
        "proofs": proofs,
    }


def _compute_uniform(params: dict[str, float], rng: np.random.Generator, trials: int) -> dict[str, Any]:
    a = _validate_finite(params.get("a", 0.0), "a")
    b = _validate_finite(params.get("b", 10.0), "b")
    if a >= b:
        raise ValueError(f"Uniform bounds must satisfy a < b, got a={a}, b={b}.")

    span = b - a
    x1 = _validate_finite(params.get("x1", params.get("lower", a + 0.2 * span)), "x1")
    x2 = _validate_finite(params.get("x2", params.get("upper", a + 0.6 * span)), "x2")
    if x1 > x2:
        raise ValueError(f"Interval bounds must satisfy x1 <= x2, got x1={x1}, x2={x2}.")

    eff_low = max(a, x1)
    eff_high = min(b, x2)
    t_prob = max(0.0, (eff_high - eff_low) / span)
    pdf_height = 1.0 / span
    t_mean = (a + b) / 2.0
    t_var = (span ** 2) / 12.0
    t_std = math.sqrt(t_var)

    samples = rng.uniform(a, b, size=trials)
    emp_mean = float(np.mean(samples))
    emp_var = float(np.var(samples, ddof=1)) if trials > 1 else 0.0
    emp_std = float(math.sqrt(emp_var))
    emp_prob = float(np.mean((samples >= x1) & (samples <= x2)))

    pad = 0.1 * span
    xs = np.linspace(a - pad, b + pad, 120)
    curve_data = []
    for xv in xs:
        x_f = float(xv)
        in_support = a <= x_f <= b
        pdf_val = pdf_height if in_support else 0.0
        cdf_val = 0.0 if x_f < a else (1.0 if x_f > b else (x_f - a) / span)
        shaded = bool(in_support and eff_low <= x_f <= eff_high)
        curve_data.append({"x": x_f, "pdf": pdf_val, "cdf": cdf_val, "shaded": shaded})

    proofs = [
        build_proof(
            title="Continuous Uniform Probability",
            formula="f(x) = 1 / (b - a),   P(x₁ ≤ X ≤ x₂) = (min(x₂, b) - max(x₁, a)) / (b - a)",
            inputs={"a": a, "b": b, "x1": x1, "x2": x2},
            substitution=f"P = ({fmt(eff_high)} - {fmt(eff_low)}) / ({fmt(b)} - {fmt(a)})",
            result=f"P({fmt(x1)} ≤ X ≤ {fmt(x2)}) = {fmt(t_prob)}   (MC: {fmt(emp_prob)})",
            interpretation=f"Every sub-interval of equal width in [{fmt(a)}, {fmt(b)}] is equally likely with density {fmt(pdf_height)}.",
        ),
        build_proof(
            title="Uniform Distribution Mean & Variance",
            formula="μ = (a + b) / 2,   σ² = (b - a)² / 12",
            inputs={"a": a, "b": b},
            substitution=f"μ = ({fmt(a)} + {fmt(b)}) / 2,   σ² = ({fmt(span)})² / 12",
            result=f"μ = {fmt(t_mean)} (MC: {fmt(emp_mean)}),   σ² = {fmt(t_var)} (MC: {fmt(emp_var)})",
            interpretation=f"The theoretical standard deviation is {fmt(t_std)} compared to {fmt(emp_std)} from {trials} Monte Carlo draws.",
        ),
    ]

    return {
        "mode": "uniform",
        "a": a,
        "b": b,
        "x1": x1,
        "x2": x2,
        "pdf_height": pdf_height,
        "theoretical_prob": t_prob,
        "theoretical_mean": t_mean,
        "theoretical_variance": t_var,
        "theoretical_std": t_std,
        "curve_data": curve_data,
        "monte_carlo": {
            "trials": trials,
            "empirical_mean": emp_mean,
            "empirical_variance": emp_var,
            "empirical_std": emp_std,
            "empirical_prob": emp_prob,
        },
        "proofs": proofs,
    }


def _compute_normal(params: dict[str, float], rng: np.random.Generator, trials: int) -> dict[str, Any]:
    mu = _validate_finite(params.get("mu", 0.0), "mu")
    sigma = _validate_finite(params.get("sigma", 1.0), "sigma")
    if sigma <= 0.0:
        raise ValueError(f"sigma must be strictly positive (> 0), got {sigma}.")

    has_lower = "lower" in params or "x1" in params
    has_upper = "upper" in params or "x2" in params
    if has_lower and has_upper:
        lower = _validate_finite(params.get("lower", params.get("x1", mu - sigma)), "lower")
        upper = _validate_finite(params.get("upper", params.get("x2", mu + sigma)), "upper")
        if lower > upper:
            raise ValueError(f"lower ({lower}) cannot exceed upper ({upper}).")
        interval_type = "interval"
    elif has_lower:
        lower = _validate_finite(params.get("lower", params.get("x1", mu)), "lower")
        upper = None
        interval_type = "right_tail"
    elif has_upper:
        lower = None
        upper = _validate_finite(params.get("upper", params.get("x2", mu)), "upper")
        interval_type = "left_tail"
    else:
        lower = mu - sigma
        upper = mu + sigma
        interval_type = "interval"

    dist = stats.norm(loc=mu, scale=sigma)
    z_lower = (lower - mu) / sigma if lower is not None else None
    z_upper = (upper - mu) / sigma if upper is not None else None

    if interval_type == "interval":
        t_prob = float(dist.cdf(upper) - dist.cdf(lower))
        sub_str = f"Φ({fmt(z_upper)}) - Φ({fmt(z_lower)})"
        label_expr = f"P({fmt(lower)} ≤ X ≤ {fmt(upper)})"
    elif interval_type == "left_tail":
        t_prob = float(dist.cdf(upper))
        sub_str = f"Φ({fmt(z_upper)})"
        label_expr = f"P(X ≤ {fmt(upper)})"
    else:
        t_prob = float(dist.sf(lower))
        sub_str = f"1 - Φ({fmt(z_lower)})"
        label_expr = f"P(X ≥ {fmt(lower)})"

    samples = rng.normal(loc=mu, scale=sigma, size=trials)
    emp_mean = float(np.mean(samples))
    emp_std = float(np.std(samples, ddof=1)) if trials > 1 else 0.0
    if interval_type == "interval":
        emp_prob = float(np.mean((samples >= lower) & (samples <= upper)))
    elif interval_type == "left_tail":
        emp_prob = float(np.mean(samples <= upper))
    else:
        emp_prob = float(np.mean(samples >= lower))

    xs = np.linspace(mu - 4.0 * sigma, mu + 4.0 * sigma, 161)
    curve_data = []
    for xv in xs:
        x_f = float(xv)
        pdf_val = float(dist.pdf(x_f))
        cdf_val = float(dist.cdf(x_f))
        if interval_type == "interval":
            shaded = bool(lower <= x_f <= upper)
        elif interval_type == "left_tail":
            shaded = bool(x_f <= upper)
        else:
            shaded = bool(x_f >= lower)
        curve_data.append({"x": x_f, "pdf": pdf_val, "cdf": cdf_val, "shaded": shaded})

    proofs = [
        build_proof(
            title="Normal Distribution Standardization & Probability",
            formula="Z = (X - μ) / σ,   P = ∫ f(x) dx",
            inputs={"mu": mu, "sigma": sigma, "lower": lower, "upper": upper, "z_lower": z_lower, "z_upper": z_upper},
            substitution=f"{label_expr} = {sub_str}",
            result=f"{label_expr} = {fmt(t_prob)}   (MC: {fmt(emp_prob)})",
            interpretation=(
                f"Using N({fmt(mu)}, {fmt(sigma)}²), the analytical probability is {fmt(t_prob * 100, 2)}%, "
                f"closely matched by {fmt(emp_prob * 100, 2)}% in {trials} simulated draws."
            ),
        )
    ]

    return {
        "mode": "normal",
        "mu": mu,
        "sigma": sigma,
        "lower": lower,
        "upper": upper,
        "interval_type": interval_type,
        "z_lower": z_lower,
        "z_upper": z_upper,
        "theoretical_prob": t_prob,
        "theoretical_mean": mu,
        "theoretical_variance": sigma ** 2,
        "theoretical_std": sigma,
        "curve_data": curve_data,
        "monte_carlo": {
            "trials": trials,
            "empirical_mean": emp_mean,
            "empirical_std": emp_std,
            "empirical_prob": emp_prob,
        },
        "proofs": proofs,
    }


def _compute_normal_approx_binomial(
    params: dict[str, float],
    rng: np.random.Generator,
    trials: int,
) -> dict[str, Any]:
    n = _validate_int(params.get("n", 30), "n", min_val=1)
    p = _validate_prob(params.get("p", 0.5), "p")
    if p <= 0.0 or p >= 1.0:
        raise ValueError("Normal approximation to binomial requires 0 < p < 1 so σ > 0.")

    if "k_low" in params or "k_high" in params:
        default_center = int(round(n * p))
        k_low = _validate_int(params.get("k_low", max(0, default_center - 2)), "k_low", min_val=0)
        k_high = _validate_int(params.get("k_high", min(n, default_center + 2)), "k_high", min_val=0)
    elif "k" in params:
        k_single = _validate_int(params["k"], "k", min_val=0)
        k_low = k_single
        k_high = k_single
    else:
        default_center = int(round(n * p))
        k_low = max(0, default_center - 2)
        k_high = min(n, default_center + 2)

    if k_low > k_high or k_high > n:
        raise ValueError(f"Must satisfy 0 <= k_low ({k_low}) <= k_high ({k_high}) <= n ({n}).")

    np_val = n * p
    nq_val = n * (1.0 - p)
    condition_met = bool(np_val >= 5.0 and nq_val >= 5.0)

    mu = np_val
    sigma = math.sqrt(n * p * (1.0 - p))
    cc_low = k_low - 0.5
    cc_high = k_high + 0.5

    binom_dist = stats.binom(n, p)
    norm_dist = stats.norm(loc=mu, scale=sigma)

    exact_prob = float(binom_dist.cdf(k_high) - (binom_dist.cdf(k_low - 1) if k_low > 0 else 0.0))
    approx_prob = float(norm_dist.cdf(cc_high) - norm_dist.cdf(cc_low))
    no_cc_prob = float(norm_dist.cdf(k_high) - norm_dist.cdf(k_low))
    abs_error = abs(exact_prob - approx_prob)

    z_low = (cc_low - mu) / sigma
    z_high = (cc_high - mu) / sigma

    samples = rng.binomial(n, p, size=trials)
    emp_prob = float(np.mean((samples >= k_low) & (samples <= k_high)))

    comparison_data = [
        {
            "x": x_i,
            "exact_pmf": float(binom_dist.pmf(x_i)),
            "normal_pdf": float(norm_dist.pdf(x_i)),
            "shaded": bool(k_low <= x_i <= k_high),
        }
        for x_i in range(n + 1)
    ]

    xs = np.linspace(max(-0.5, mu - 4.0 * sigma), min(n + 0.5, mu + 4.0 * sigma), 161)
    curve_data = [
        {
            "x": float(xv),
            "pdf": float(norm_dist.pdf(xv)),
            "shaded": bool(cc_low <= float(xv) <= cc_high),
        }
        for xv in xs
    ]

    proofs = [
        build_proof(
            title="Rule-of-Thumb Condition Check",
            formula="np ≥ 5  and  n(1 - p) ≥ 5",
            inputs={"n": n, "p": p, "np": np_val, "n(1-p)": nq_val},
            substitution=f"np = {n}×{fmt(p)} = {fmt(np_val, 2)},   n(1-p) = {n}×{fmt(1 - p)} = {fmt(nq_val, 2)}",
            result=f"Condition {'MET' if condition_met else 'NOT MET'} (μ = {fmt(mu)}, σ = {fmt(sigma)})",
            interpretation=(
                "Both np and n(1-p) are at least 5, so the normal curve approximates the binomial distribution accurately."
                if condition_met
                else "At least one of np or n(1-p) is below 5; the normal approximation may exhibit noticeable skewness error."
            ),
        ),
        build_proof(
            title="Continuity Correction & Approximation Error",
            formula="P(k₁ ≤ X ≤ k₂) ≈ Φ((k₂ + 0.5 - μ)/σ) - Φ((k₁ - 0.5 - μ)/σ)",
            inputs={"k_low": k_low, "k_high": k_high, "cc_low": cc_low, "cc_high": cc_high, "z_low": z_low, "z_high": z_high},
            substitution=f"Φ({fmt(z_high)}) - Φ({fmt(z_low)})",
            result=f"Normal Approx = {fmt(approx_prob)},   Exact Binomial = {fmt(exact_prob)},   |Error| = {fmt(abs_error)}",
            interpretation=(
                f"Applying the ±0.5 continuity correction bridges discrete bars to continuous area, giving an absolute "
                f"approximation error of {fmt(abs_error)} (MC empirical: {fmt(emp_prob)})."
            ),
        ),
    ]

    return {
        "mode": "normal_approx_binomial",
        "n": n,
        "p": p,
        "k_low": k_low,
        "k_high": k_high,
        "cc_low": cc_low,
        "cc_high": cc_high,
        "np": np_val,
        "nq": nq_val,
        "condition_met": condition_met,
        "mu": mu,
        "sigma": sigma,
        "exact_binomial_prob": exact_prob,
        "normal_approx_prob": approx_prob,
        "normal_no_cc_prob": no_cc_prob,
        "absolute_error": abs_error,
        "comparison_data": comparison_data,
        "curve_data": curve_data,
        "monte_carlo": {
            "trials": trials,
            "empirical_prob": emp_prob,
        },
        "proofs": proofs,
    }


def compute_clo2(
    mode: str,
    params: dict[str, float] | None = None,
    monte_carlo_trials: int = 5000,
    seed: int = 42,
) -> dict[str, Any]:
    """Compute CLO-2 probability, combinatorics, distributions, and Monte Carlo verification."""
    if isinstance(monte_carlo_trials, bool) or not isinstance(monte_carlo_trials, (int, np.integer)):
        raise ValueError("monte_carlo_trials must be an integer >= 1.")
    trials = int(monte_carlo_trials)
    if trials < 1:
        raise ValueError("monte_carlo_trials must be >= 1.")

    safe_params = dict(params or {})
    rng = np.random.default_rng(int(seed))

    handlers = {
        "basic": lambda: _compute_basic(safe_params, rng, trials),
        "conditional": lambda: _compute_conditional(safe_params, rng, trials),
        "bayes": lambda: _compute_bayes(safe_params, rng, trials),
        "total_prob": lambda: _compute_total_prob(safe_params, rng, trials),
        "perm_comb": lambda: _compute_perm_comb(safe_params),
        "binomial": lambda: _compute_binomial(safe_params, rng, trials),
        "uniform": lambda: _compute_uniform(safe_params, rng, trials),
        "normal": lambda: _compute_normal(safe_params, rng, trials),
        "normal_approx_binomial": lambda: _compute_normal_approx_binomial(safe_params, rng, trials),
    }

    if mode not in handlers:
        raise ValueError(f"Unsupported CLO-2 mode '{mode}'. Supported modes: {sorted(handlers.keys())}.")

    return sanitize_value(handlers[mode]())
