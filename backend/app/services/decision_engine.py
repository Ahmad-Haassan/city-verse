from __future__ import annotations

from typing import Any, Dict, List


def generate_statistical_insights(sim_result: Dict[str, Any]) -> List[Dict[str, str]]:
    """
    Generate deterministic, rule-based statistical insights derived strictly from
    computed simulation thresholds, confidence intervals, correlations, and
    conditional risk probabilities.
    """
    insights: List[Dict[str, str]] = []
    params = sim_result["parameters"]
    traffic = sim_result["traffic"]
    energy = sim_result["energy"]
    population = sim_result["population"]
    env = sim_result["environment"]
    water = sim_result["water"]
    risk = sim_result["risk"]

    # 1. Traffic congestion & regression/speed insight
    cong_p = float(traffic["congestion_probability"])
    util_pct = float(traffic["road_utilization_pct"])
    if cong_p >= 0.60 or util_pct >= 92.0:
        insights.append(
            {
                "id": "ins-traffic-critical",
                "title": "High Corridor Congestion Probability Detected",
                "severity": "critical",
                "module": "traffic",
                "evidence": (
                    f"Road utilization is {util_pct:.1f}% with congestion probability "
                    f"{cong_p * 100:.1f}% and mean speed {traffic['speed_mean']:.1f} km/h "
                    f"(std = {traffic['speed_std']:.1f} km/h)."
                ),
                "recommended_action": (
                    "Optimize signal cycle timing near 45s or shift 15-20% peak demand via staggered transit."
                ),
                "assumptions": "Normal-tail queue threshold around 78% utilization with binomial incident compounding.",
            }
        )
    elif cong_p >= 0.35:
        insights.append(
            {
                "id": "ins-traffic-elevated",
                "title": "Moderate Traffic Bottleneck Risk",
                "severity": "warning",
                "module": "traffic",
                "evidence": (
                    f"Congestion probability is {cong_p * 100:.1f}% at hour {params['time_of_day_hour']:02d}:00 "
                    f"(flow {traffic['traffic_flow_rate_vph']:.0f} vph, regression r = {traffic['correlation_r']:.2f})."
                ),
                "recommended_action": "Test alternative signal timings in Signal Comparison to reduce queue delay.",
                "assumptions": "Linear hourly trend approximation paired with Greenshields speed-density decay.",
            }
        )
    else:
        insights.append(
            {
                "id": "ins-traffic-optimal",
                "title": "Traffic Corridor Operating Within Nominal Bounds",
                "severity": "positive",
                "module": "traffic",
                "evidence": (
                    f"Congestion probability is low ({cong_p * 100:.1f}%) and travel time is "
                    f"{traffic['estimated_travel_time_min']:.1f} min across a 15 km reference corridor."
                ),
                "recommended_action": "Maintain current signal phasing and monitor rush-hour inflow variance.",
                "assumptions": "Assumes uniform lane distribution and stationary incident probability.",
            }
        )

    # 2. Energy demand & confidence interval insight
    energy_short_p = float(energy["shortage_probability"])
    if energy_short_p >= 0.30 or energy["predicted_shortage_mw"] > 0:
        insights.append(
            {
                "id": "ins-energy-shortage",
                "title": "Grid Reserve Margin Below Safe Threshold",
                "severity": "critical" if energy_short_p >= 0.50 else "warning",
                "module": "energy",
                "evidence": (
                    f"Total demand {energy['total_demand_mw']:.1f} MW (95% CI: "
                    f"[{energy['demand_ci_low']:.1f}, {energy['demand_ci_high']:.1f}] MW) yields "
                    f"shortage probability {energy_short_p * 100:.1f}% vs {params['power_capacity_mw']:.0f} MW nominal capacity."
                ),
                "recommended_action": (
                    "Expand peak generation capacity or increase renewable + battery dispatch by "
                    f"{max(30.0, energy['predicted_shortage_mw'] + 25.0):.0f} MW."
                ),
                "assumptions": "Daily demand modeled as Normal(mu, sigma) with t-distribution 95% CI across 24 hourly periods.",
            }
        )
    elif params["renewable_pct"] >= 40.0:
        insights.append(
            {
                "id": "ins-energy-clean",
                "title": "Strong Renewable Penetration & Grid Headroom",
                "severity": "positive",
                "module": "energy",
                "evidence": (
                    f"Renewables supply {energy['renewable_contribution_mw']:.1f} MW "
                    f"({params['renewable_pct']:.0f}% share) with shortage probability {energy_short_p * 100:.1f}%."
                ),
                "recommended_action": "Preserve reserve margin and pair solar/wind share with peak demand shifting.",
                "assumptions": "Assumes dispatchable renewable availability factor across diurnal curve.",
            }
        )

    # 3. Environment & correlation insight
    avg_aqi = float(env["avg_aqi"])
    exceed_p = float(env["exceed_threshold_prob"])
    if avg_aqi > 100.0 or exceed_p >= 0.40:
        insights.append(
            {
                "id": "ins-env-aqi",
                "title": "Air Quality Exceedance Risk Above AQI 100",
                "severity": "critical" if avg_aqi > 135.0 else "warning",
                "module": "environment",
                "evidence": (
                    f"Mean AQI is {avg_aqi:.1f} ({env['aqi_category']}) with P(AQI > 100) = "
                    f"{exceed_p * 100:.1f}%. Green-space vs AQI correlation r = {env['correlation_green_aqi']:.2f}."
                ),
                "recommended_action": (
                    "Lower vehicle/industrial emission factors and expand urban canopy cover beyond 28%."
                ),
                "assumptions": "AQI modeled as Normal(mu, sigma) under steady-state Gaussian wind dispersion.",
            }
        )
    else:
        insights.append(
            {
                "id": "ins-env-healthy",
                "title": "Green Canopy & Wind Dispersion Keep AQI Controlled",
                "severity": "info",
                "module": "environment",
                "evidence": (
                    f"Mean AQI is {avg_aqi:.1f} ({env['aqi_category']}); green space provides "
                    f"-{env['green_space_reduction_aqi']:.1f} AQI mitigation (r = {env['correlation_green_aqi']:.2f})."
                ),
                "recommended_action": "Protect green-zone buffer belts against industrial encroachment.",
                "assumptions": "Linear particulate attenuation per percentage point of urban green cover.",
            }
        )

    # 4. Water & Chebyshev bound insight
    water_short_p = float(water["shortage_probability"])
    if water_short_p >= 0.25 or water["reservoir_depletion_days"] < 90:
        insights.append(
            {
                "id": "ins-water-stress",
                "title": "Water Supply Deficit & Reservoir Drawdown Alert",
                "severity": "critical" if water_short_p >= 0.50 else "warning",
                "module": "water",
                "evidence": (
                    f"Demand ({water['total_demand_ml']:.1f} ML/day) vs effective supply "
                    f"({water['effective_supply_ml']:.1f} ML/day) creates P(Shortage) = {water_short_p * 100:.1f}% "
                    f"and {water['reservoir_depletion_days']:.0f} days reservoir buffer."
                ),
                "recommended_action": (
                    f"Repair distribution mains to cut {params['leakage_pct']:.1f}% leakage below 8% "
                    "and enforce seasonal conservation."
                ),
                "assumptions": f"Chebyshev distribution-free bound guarantees >= {water['chebyshev_bound_pct']:.1f}% within k=2 SD.",
            }
        )

    # 5. Population & housing deficit insight
    if population["housing_deficit"] > 0:
        insights.append(
            {
                "id": "ins-pop-housing",
                "title": "Projected Housing Deficit Under Net Growth",
                "severity": "warning" if population["housing_deficit"] < 40000 else "critical",
                "module": "population",
                "evidence": (
                    f"At {population['growth_rate_pct']:.2f}% annual growth over {params['forecast_years']} years, "
                    f"population reaches {population['projected_population']:,}, creating a "
                    f"{population['housing_deficit']:,}-unit housing deficit."
                ),
                "recommended_action": (
                    "Plan phased multi-family housing permits and expand utility baselines "
                    f"to {population['future_energy_mw']:.0f} MW and {population['future_water_ml']:.0f} ML/day."
                ),
                "assumptions": "Compound exponential growth P(t)=P0*(1+r)^t with 2.75 persons/household occupancy.",
            }
        )

    # 6. Conditional Risk / Bayes coupling insight
    insights.append(
        {
            "id": "ins-risk-bayes",
            "title": f"Compound Risk Driver: {risk['most_influential_factor']}",
            "severity": (
                "critical"
                if risk["risk_classification"] == "Critical"
                else "warning"
                if risk["risk_classification"] == "High"
                else "info"
            ),
            "module": "risk",
            "evidence": (
                f"Overall risk index is {risk['overall_risk_score']:.1f}/100 ({risk['risk_classification']}). "
                f"Bayesian coupling identifies '{risk['most_influential_factor']}' as the dominant cascading risk."
            ),
            "recommended_action": risk["interventions"][0] if risk["interventions"] else "Monitor cascading dependencies.",
            "assumptions": "Conditional probabilities evaluated via Law of Total Probability and Bayes' Theorem.",
        }
    )

    return insights
