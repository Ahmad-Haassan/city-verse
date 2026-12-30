from __future__ import annotations

import json
import math

import numpy as np
import pytest
from scipy import stats

from app.models.schemas import MathProof
from app.statistics import (
    compute_clo1,
    compute_clo2,
    compute_clo3,
    run_clt_simulation,
)


def _assert_valid_json_and_proofs(payload: dict) -> None:
    """Verify strict JSON serializability (no NumPy scalars, no NaN/Inf) and MathProof schema."""
    dumped = json.dumps(payload, allow_nan=False)
    assert isinstance(dumped, str)
    assert "proofs" in payload and len(payload["proofs"]) >= 1
    for proof in payload["proofs"]:
        validated = MathProof(**proof)
        assert validated.title
        assert validated.formula
        assert validated.substitution
        assert validated.result
        assert validated.interpretation


class TestCLO1Descriptive:
    def test_known_analytical_values(self):
        data = [2, 4, 4, 4, 5, 5, 7, 9]
        res = compute_clo1(data, target_value=9.0, chebyshev_k=2.0)
        _assert_valid_json_and_proofs(res)

        assert res["n"] == 8
        assert res["mean"] == pytest.approx(5.0)
        assert res["median"] == pytest.approx(4.5)
        assert res["modes"] == [4.0]
        assert res["mode_type"] == "unimodal"
        assert res["min"] == pytest.approx(2.0)
        assert res["max"] == pytest.approx(9.0)
        assert res["range"] == pytest.approx(7.0)
        assert res["population_variance"] == pytest.approx(4.0)
        assert res["population_std"] == pytest.approx(2.0)
        assert res["sample_variance"] == pytest.approx(32.0 / 7.0)
        assert res["sample_std"] == pytest.approx(math.sqrt(32.0 / 7.0))
        assert res["target_z_score"] == pytest.approx((9.0 - 5.0) / math.sqrt(32.0 / 7.0))
        assert res["chebyshev_min_proportion"] == pytest.approx(0.75)
        assert res["chebyshev_empirical_proportion"] >= 0.75
        assert len(res["histogram"]) >= 1
        assert len(res["proofs"]) == 5

    def test_multimodal_and_no_unique_mode(self):
        bimodal = compute_clo1([1, 1, 2, 2, 3])
        assert bimodal["modes"] == [1.0, 2.0]
        assert bimodal["mode_type"] == "multimodal"

        no_mode = compute_clo1([10, 20, 30, 40])
        assert no_mode["modes"] == []
        assert no_mode["mode_type"] == "no_unique_mode"

    def test_skewness_classifications(self):
        sym = compute_clo1([1, 2, 3, 4, 5, 6, 7])
        assert sym["distribution_shape"] == "Symmetric"

        right_high = compute_clo1([1, 1, 1, 2, 2, 3, 20, 50])
        assert right_high["distribution_shape"] == "Highly Right-Skewed"

        left_high = compute_clo1([-50, -20, -3, -2, -2, -1, -1, -1])
        assert left_high["distribution_shape"] == "Highly Left-Skewed"

    def test_outliers_and_boxplot_quartiles(self):
        data = [10, 11, 12, 12, 13, 14, 15, 45]
        res = compute_clo1(data)
        _assert_valid_json_and_proofs(res)
        assert 45.0 in res["outliers"]
        assert res["iqr"] == pytest.approx(res["q3"] - res["q1"])
        assert res["whisker_high"] < 45.0

    def test_constant_array_and_zero_mean_guards(self):
        const_res = compute_clo1([7.0, 7.0, 7.0, 7.0], target_value=7.0)
        _assert_valid_json_and_proofs(const_res)
        assert const_res["sample_std"] == 0.0
        assert const_res["population_std"] == 0.0
        assert const_res["cv_pct"] == 0.0
        assert const_res["skewness"] == 0.0
        assert const_res["target_z_score"] == 0.0
        assert const_res["z_scores"] == [0.0, 0.0, 0.0, 0.0]
        assert const_res["chebyshev_empirical_proportion"] == 1.0

        zero_mean_res = compute_clo1([-2.0, 2.0])
        _assert_valid_json_and_proofs(zero_mean_res)
        assert zero_mean_res["mean"] == 0.0
        assert zero_mean_res["cv_pct"] is None

    def test_validation_errors(self):
        with pytest.raises(ValueError):
            compute_clo1([])
        with pytest.raises(ValueError):
            compute_clo1([1.0, float("nan"), 3.0])
        with pytest.raises(ValueError):
            compute_clo1([1.0, float("inf")])
        with pytest.raises(ValueError):
            compute_clo1([1.0, 2.0, 3.0], chebyshev_k=1.0)
        with pytest.raises(ValueError):
            compute_clo1([True, 2.0])  # type: ignore[list-item]


class TestCLO2Probability:
    def test_basic_probability(self):
        res = compute_clo2("basic", {"p_a": 0.4, "p_b": 0.5, "p_a_and_b": 0.2}, monte_carlo_trials=4000, seed=42)
        _assert_valid_json_and_proofs(res)
        assert res["p_a_or_b"] == pytest.approx(0.7)
        assert res["are_independent"] is True
        assert res["are_mutually_exclusive"] is False
        assert abs(res["monte_carlo"]["p_a_or_b"] - 0.7) < 0.03

    def test_conditional_and_tree(self):
        res = compute_clo2("conditional", {"p_a": 0.4, "p_b": 0.5, "p_a_and_b": 0.15}, monte_carlo_trials=5000, seed=7)
        _assert_valid_json_and_proofs(res)
        assert res["p_a_given_b"] == pytest.approx(0.30)
        assert res["p_b_given_a"] == pytest.approx(0.375)
        assert len(res["probability_tree"]) == 7
        assert abs(res["monte_carlo"]["p_a_given_b"] - 0.30) < 0.04

    def test_bayes_theorem_exact_and_mc(self):
        res = compute_clo2(
            "bayes",
            {"p_a": 0.01, "p_b_given_a": 0.99, "p_b_given_not_a": 0.05},
            monte_carlo_trials=10000,
            seed=123,
        )
        _assert_valid_json_and_proofs(res)
        expected_pb = 0.01 * 0.99 + 0.99 * 0.05
        expected_post = (0.01 * 0.99) / expected_pb
        assert res["p_b"] == pytest.approx(expected_pb)
        assert res["p_a_given_b"] == pytest.approx(expected_post)
        assert len(res["probability_tree"]) == 7
        assert abs(res["monte_carlo"]["p_a_given_b"] - expected_post) < 0.03

    def test_total_probability(self):
        res = compute_clo2(
            "total_prob",
            {
                "p_a1": 0.5,
                "p_a2": 0.3,
                "p_a3": 0.2,
                "p_b_given_a1": 0.1,
                "p_b_given_a2": 0.2,
                "p_b_given_a3": 0.5,
            },
            monte_carlo_trials=6000,
        )
        _assert_valid_json_and_proofs(res)
        assert res["p_b"] == pytest.approx(0.5 * 0.1 + 0.3 * 0.2 + 0.2 * 0.5)
        assert len(res["probability_tree"]) == 10

    def test_perm_comb(self):
        res = compute_clo2("perm_comb", {"n": 6, "r": 2})
        _assert_valid_json_and_proofs(res)
        assert res["permutations"] == 30
        assert res["combinations"] == 15

    def test_binomial(self):
        res = compute_clo2("binomial", {"n": 10, "p": 0.5, "k": 5}, monte_carlo_trials=6000)
        _assert_valid_json_and_proofs(res)
        assert res["pmf_at_k"] == pytest.approx(252.0 / 1024.0)
        assert res["theoretical_mean"] == pytest.approx(5.0)
        assert res["theoretical_variance"] == pytest.approx(2.5)
        assert len(res["pmf_cdf_data"]) == 11
        assert abs(res["monte_carlo"]["empirical_mean"] - 5.0) < 0.1

    def test_uniform(self):
        res = compute_clo2("uniform", {"a": 0.0, "b": 10.0, "x1": 2.0, "x2": 6.0}, monte_carlo_trials=5000)
        _assert_valid_json_and_proofs(res)
        assert res["theoretical_prob"] == pytest.approx(0.4)
        assert res["theoretical_mean"] == pytest.approx(5.0)
        assert res["theoretical_variance"] == pytest.approx(100.0 / 12.0)
        assert abs(res["monte_carlo"]["empirical_prob"] - 0.4) < 0.03

    def test_normal(self):
        res = compute_clo2("normal", {"mu": 0.0, "sigma": 1.0, "lower": -1.0, "upper": 1.0}, monte_carlo_trials=8000)
        _assert_valid_json_and_proofs(res)
        expected = float(stats.norm.cdf(1.0) - stats.norm.cdf(-1.0))
        assert res["theoretical_prob"] == pytest.approx(expected)
        assert abs(res["monte_carlo"]["empirical_prob"] - expected) < 0.03

    def test_normal_approx_binomial(self):
        res = compute_clo2("normal_approx_binomial", {"n": 40, "p": 0.5, "k_low": 18, "k_high": 22})
        _assert_valid_json_and_proofs(res)
        assert res["condition_met"] is True
        exact = float(stats.binom.cdf(22, 40, 0.5) - stats.binom.cdf(17, 40, 0.5))
        assert res["exact_binomial_prob"] == pytest.approx(exact)
        assert res["absolute_error"] < 0.01

        bad_cond = compute_clo2("normal_approx_binomial", {"n": 10, "p": 0.1, "k_low": 0, "k_high": 2})
        assert bad_cond["condition_met"] is False

    def test_clo2_validation_errors(self):
        with pytest.raises(ValueError):
            compute_clo2("basic", {"p_a": 1.2, "p_b": 0.5})
        with pytest.raises(ValueError):
            compute_clo2("basic", {"p_a": 0.3, "p_b": 0.4, "p_a_and_b": 0.35})
        with pytest.raises(ValueError):
            compute_clo2("bayes", {"p_a": 0.5, "p_b_given_a": 0.0, "p_b_given_not_a": 0.0})
        with pytest.raises(ValueError):
            compute_clo2("total_prob", {"p_a1": 0.4, "p_a2": 0.4, "p_a3": 0.4})
        with pytest.raises(ValueError):
            compute_clo2("perm_comb", {"n": 4, "r": 5})
        with pytest.raises(ValueError):
            compute_clo2("normal", {"mu": 0.0, "sigma": 0.0})
        with pytest.raises(ValueError):
            compute_clo2("uniform", {"a": 5.0, "b": 5.0})
        with pytest.raises(ValueError):
            compute_clo2("normal_approx_binomial", {"n": 20, "p": 1.0})
        with pytest.raises(ValueError):
            compute_clo2("unknown_mode", {})


class TestCLO3Inference:
    def test_z_test(self):
        values = [104.0, 106.0, 105.0, 107.0, 103.0, 105.0, 108.0, 102.0, 106.0, 104.0]
        res = compute_clo3("z_test", alpha=0.05, alternative="two-sided", values=values, hypothesized_mean=100.0, pop_std=3.0)
        _assert_valid_json_and_proofs(res)
        expected_z = (105.0 - 100.0) / (3.0 / math.sqrt(10))
        assert res["test_statistic"] == pytest.approx(expected_z)
        assert res["reject_null"] is True
        assert res["decision"] == "Reject H0"
        assert "Accept H0" not in res["decision"]

    def test_one_sample_and_two_sample_t_test(self):
        vals = [10.2, 9.8, 10.1, 10.4, 9.9, 10.0, 10.3]
        res = compute_clo3("t_test", alpha=0.05, alternative="two-sided", values=vals, hypothesized_mean=10.0)
        _assert_valid_json_and_proofs(res)
        scipy_res = stats.ttest_1samp(vals, 10.0)
        assert res["test_statistic"] == pytest.approx(float(scipy_res.statistic))
        assert res["p_value"] == pytest.approx(float(scipy_res.pvalue))
        assert res["decision"] in ("Reject H0", "Fail to Reject H0")

        g1 = [12.0, 14.0, 15.0, 13.0, 16.0]
        g2 = [8.0, 9.0, 7.0, 10.0, 8.5]
        res2 = compute_clo3("t_test", alpha=0.05, alternative="greater", values=g1, values2=g2, hypothesized_mean=0.0)
        _assert_valid_json_and_proofs(res2)
        scipy_welch = stats.ttest_ind(g1, g2, equal_var=False, alternative="greater")
        assert res2["test_statistic"] == pytest.approx(float(scipy_welch.statistic))
        assert res2["p_value"] == pytest.approx(float(scipy_welch.pvalue))
        assert res2["decision"] == "Reject H0"

    def test_chi_square_goodness_of_fit(self):
        obs = [50, 30, 20]
        exp = [40, 40, 20]
        res = compute_clo3("chi_square", alpha=0.05, observed_counts=obs, expected_counts=exp)
        _assert_valid_json_and_proofs(res)
        scipy_chi = stats.chisquare(obs, exp)
        assert res["test_statistic"] == pytest.approx(float(scipy_chi.statistic))
        assert res["p_value"] == pytest.approx(float(scipy_chi.pvalue))

    def test_f_test(self):
        g1 = [10, 20, 30, 40, 50]
        g2 = [10, 11, 12, 11, 10]
        res = compute_clo3("f_test", alpha=0.05, alternative="two-sided", values=g1, values2=g2)
        _assert_valid_json_and_proofs(res)
        expected_f = float(np.var(g1, ddof=1) / np.var(g2, ddof=1))
        assert res["test_statistic"] == pytest.approx(expected_f)
        assert res["confidence_interval"]["low"] < expected_f < res["confidence_interval"]["high"]

    def test_correlation_regression(self):
        x = [1.0, 2.0, 3.0, 4.0, 5.0]
        y = [3.0, 5.0, 7.0, 9.0, 11.0]
        perfect = compute_clo3("correlation_regression", alpha=0.05, values=x, values2=y)
        _assert_valid_json_and_proofs(perfect)
        assert perfect["r"] == pytest.approx(1.0)
        assert perfect["r_squared"] == pytest.approx(1.0)
        assert perfect["slope"] == pytest.approx(2.0)
        assert perfect["intercept"] == pytest.approx(1.0)
        assert perfect["p_value"] == pytest.approx(0.0)
        assert len(perfect["scatter_points"]) == 5

        y_noisy = [2.8, 5.3, 6.9, 9.4, 10.7]
        noisy = compute_clo3("correlation_regression", alpha=0.05, values=x, values2=y_noisy)
        lin = stats.linregress(x, y_noisy)
        assert noisy["r"] == pytest.approx(float(lin.rvalue))
        assert noisy["slope"] == pytest.approx(float(lin.slope))
        assert noisy["p_value"] == pytest.approx(float(lin.pvalue))

    def test_confidence_interval(self):
        vals = [12.0, 14.0, 13.0, 15.0, 11.0, 13.0]
        res = compute_clo3("confidence_interval", alpha=0.05, values=vals, hypothesized_mean=13.0)
        _assert_valid_json_and_proofs(res)
        ci = res["confidence_interval"]
        assert ci["low"] < 13.0 < ci["high"]
        assert ci["level"] == pytest.approx(0.95)
        assert res["decision"] == "Fail to Reject H0"

    def test_clo3_validation_errors(self):
        with pytest.raises(ValueError):
            compute_clo3("t_test", alpha=0.6, values=[1, 2, 3])
        with pytest.raises(ValueError):
            compute_clo3("z_test", values=[1, 2, 3], pop_std=None)
        with pytest.raises(ValueError):
            compute_clo3("t_test", values=[5.0, 5.0, 5.0])
        with pytest.raises(ValueError):
            compute_clo3("chi_square", observed_counts=[10, 20], expected_counts=[0, 30])
        with pytest.raises(ValueError):
            compute_clo3("f_test", values=[2.0, 2.0, 2.0], values2=[1.0, 2.0, 3.0])
        with pytest.raises(ValueError):
            compute_clo3("correlation_regression", values=[1.0, 2.0], values2=[3.0, 4.0])
        with pytest.raises(ValueError):
            compute_clo3("correlation_regression", values=[1.0, 2.0, 3.0], values2=[4.0, 4.0, 4.0])


class TestCLTSimulator:
    @pytest.mark.parametrize(
        "dist,p1,p2",
        [
            ("uniform", 0.0, 12.0),
            ("exponential", 2.5, 10.0),
            ("bimodal", -3.0, 3.0),
            ("skewed_right", 2.0, 3.0),
            ("normal", 10.0, 2.0),
        ],
    )
    def test_all_distributions(self, dist: str, p1: float, p2: float):
        res = run_clt_simulation(distribution=dist, param1=p1, param2=p2, sample_size=36, num_samples=500, seed=42)
        _assert_valid_json_and_proofs(res)
        assert res["theoretical_se"] == pytest.approx(res["population_std"] / 6.0)
        assert len(res["sample_means"]) == 500
        assert len(res["population_histogram"]) > 0
        assert len(res["sampling_histogram"]) > 0
        assert abs(res["empirical_mean_of_means"] - res["population_mean"]) < 1.5 * res["theoretical_se"]

    def test_se_decreases_with_sample_size(self):
        small_n = run_clt_simulation("exponential", param1=2.0, sample_size=4, num_samples=500, seed=42)
        large_n = run_clt_simulation("exponential", param1=2.0, sample_size=64, num_samples=500, seed=42)
        assert large_n["theoretical_se"] < small_n["theoretical_se"]
        assert large_n["empirical_se"] < small_n["empirical_se"]
        assert abs(large_n["normality_skewness"]) < abs(small_n["normality_skewness"])

    def test_clt_validation_errors(self):
        with pytest.raises(ValueError):
            run_clt_simulation("uniform", param1=5.0, param2=5.0)
        with pytest.raises(ValueError):
            run_clt_simulation("exponential", param1=-1.0)
        with pytest.raises(ValueError):
            run_clt_simulation("skewed_right", param1=0.0, param2=2.0)
        with pytest.raises(ValueError):
            run_clt_simulation("normal", sample_size=1)
        with pytest.raises(ValueError):
            run_clt_simulation("normal", num_samples=5)
