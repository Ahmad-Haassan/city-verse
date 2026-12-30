from __future__ import annotations

import math
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from scipy.stats import binom, norm, t as student_t

from app.models.schemas import CityParameters
from app.services.decision_engine import generate_statistical_insights


def to_py(obj: Any) -> Any:
    """Recursively convert NumPy scalars/arrays to native Python JSON-safe types."""
    if isinstance(obj, dict):
        return {str(k): to_py(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [to_py(v) for v in obj]
    if isinstance(obj, np.ndarray):
        return [to_py(v) for v in obj.tolist()]
    if isinstance(obj, np.bool_):
        return bool(obj)
    if isinstance(obj, np.integer):
        return int(obj)
    if isinstance(obj, np.floating):
        val = float(obj)
        if math.isnan(val) or math.isinf(val):
            return 0.0
        return val
    if isinstance(obj, float):
        if math.isnan(obj) or math.isinf(obj):
            return 0.0
        return obj
    return obj


def _make_proof(
    title: str,
    formula: str,
    inputs: Dict[str, Any],
    substitution: str,
    result: str,
    interpretation: str,
) -> Dict[str, Any]:
    return {
        "title": title,
        "formula": formula,
        "inputs": to_py(inputs),
        "substitution": substitution,
        "result": result,
        "interpretation": interpretation,
    }


def _apply_emergency_modifiers(params: CityParameters) -> Tuple[Dict[str, Any], Optional[str]]:
    eff = params.model_dump()
    event = params.emergency_event
    sev = float(params.emergency_severity)
    dur = int(params.emergency_duration_hours)

    if event == "none" or sev <= 0.0:
        return eff, None

    dur_scale = min(1.30, 0.75 + dur / 48.0)

    if event == "heavy_rainfall":
        eff["avg_vehicle_speed"] = max(8.0, params.avg_vehicle_speed * (1.0 - 0.34 * sev))
        eff["road_capacity"] = int(max(5000, params.road_capacity * (1.0 - 0.18 * sev)))
        eff["incident_probability"] = min(0.95, params.incident_probability + 0.26 * sev)
        eff["wind_speed_kmh"] = min(80.0, params.wind_speed_kmh * (1.0 + 0.18 * sev))
        eff["water_supply_ml_day"] = min(1000.0, params.water_supply_ml_day + 18.0 * sev)
        eff["leakage_pct"] = min(50.0, params.leakage_pct + 2.5 * sev)
        summary = (
            f"Heavy Rainfall (severity {sev * 100:.0f}%, {dur}h): vehicle speed reduced to "
            f"{eff['avg_vehicle_speed']:.1f} km/h, road capacity cut to {eff['road_capacity']:,}, "
            f"incident probability raised to {eff['incident_probability'] * 100:.1f}%, and "
            f"reservoir inflow boosted to {eff['water_supply_ml_day']:.1f} ML/day."
        )
    elif event == "heatwave":
        eff["temperature_c"] = min(55.0, params.temperature_c + 9.5 * sev * min(1.15, dur_scale))
        eff["seasonal_demand_factor"] = min(1.8, params.seasonal_demand_factor + 0.24 * sev)
        eff["daily_water_per_capita_l"] = min(500.0, params.daily_water_per_capita_l + 22.0 * sev)
        eff["power_capacity_mw"] = max(50.0, params.power_capacity_mw * (1.0 - 0.08 * sev))
        eff["wind_speed_kmh"] = max(1.0, params.wind_speed_kmh * (1.0 - 0.15 * sev))
        summary = (
            f"Heatwave (severity {sev * 100:.0f}%, {dur}h): ambient temperature spiked to "
            f"{eff['temperature_c']:.1f}°C, cooling & water demand factor raised to "
            f"{eff['seasonal_demand_factor']:.2f}x, and thermal grid derating reduced capacity to "
            f"{eff['power_capacity_mw']:.0f} MW."
        )
    elif event == "electricity_shortage":
        eff["power_capacity_mw"] = max(50.0, params.power_capacity_mw * (1.0 - 0.34 * sev * min(1.15, dur_scale)))
        eff["signal_duration_sec"] = min(150.0, params.signal_duration_sec + 18.0 * sev)
        summary = (
            f"Electricity Shortage (severity {sev * 100:.0f}%, {dur}h): available grid capacity "
            f"dropped to {eff['power_capacity_mw']:.1f} MW with traffic signal fallback adding "
            f"+{eff['signal_duration_sec'] - params.signal_duration_sec:.1f}s cycle delay."
        )
    elif event == "water_shortage":
        eff["water_supply_ml_day"] = max(10.0, params.water_supply_ml_day * (1.0 - 0.40 * sev * min(1.15, dur_scale)))
        eff["reservoir_capacity_ml"] = max(200.0, params.reservoir_capacity_ml * (1.0 - 0.22 * sev))
        summary = (
            f"Water Shortage (severity {sev * 100:.0f}%, {dur}h): daily supply restricted to "
            f"{eff['water_supply_ml_day']:.1f} ML/day and usable reservoir storage reduced to "
            f"{eff['reservoir_capacity_ml']:.0f} ML."
        )
    elif event == "traffic_disruption":
        eff["road_capacity"] = int(max(5000, params.road_capacity * (1.0 - 0.42 * sev)))
        eff["avg_vehicle_speed"] = max(6.0, params.avg_vehicle_speed * (1.0 - 0.34 * sev))
        eff["incident_probability"] = min(0.95, params.incident_probability + 0.24 * sev)
        summary = (
            f"Traffic Disruption (severity {sev * 100:.0f}%, {dur}h): effective road capacity cut "
            f"to {eff['road_capacity']:,} vehicles, mean speed lowered to {eff['avg_vehicle_speed']:.1f} km/h, "
            f"and incident risk raised to {eff['incident_probability'] * 100:.1f}%."
        )
    elif event == "population_influx":
        eff["population"] = int(min(5_000_000, params.population * (1.0 + 0.24 * sev)))
        eff["vehicle_count"] = int(min(200_000, params.vehicle_count * (1.0 + 0.20 * sev)))
        eff["traffic_density"] = min(1.5, params.traffic_density * (1.0 + 0.18 * sev))
        summary = (
            f"Population Influx (severity {sev * 100:.0f}%, {dur}h): effective urban population surged "
            f"to {eff['population']:,} residents and active vehicles rose to {eff['vehicle_count']:,}."
        )
    elif event == "high_pollution":
        eff["vehicle_emissions_factor"] = min(3.0, params.vehicle_emissions_factor * (1.0 + 0.65 * sev))
        eff["industrial_emissions_factor"] = min(3.0, params.industrial_emissions_factor * (1.0 + 0.75 * sev))
        eff["wind_speed_kmh"] = max(1.0, params.wind_speed_kmh * (1.0 - 0.32 * sev))
        summary = (
            f"High Pollution Episode (severity {sev * 100:.0f}%, {dur}h): vehicle & industrial emission "
            f"factors rose to {eff['vehicle_emissions_factor']:.2f}x / {eff['industrial_emissions_factor']:.2f}x "
            f"while wind dispersion fell to {eff['wind_speed_kmh']:.1f} km/h."
        )
    else:
        summary = None

    return eff, summary


def _diurnal_traffic_factor(hour: int) -> float:
    morning = math.exp(-((hour - 8.5) / 2.2) ** 2)
    evening = 1.08 * math.exp(-((hour - 18.0) / 2.6) ** 2)
    return 0.42 + 0.56 * min(1.25, morning + evening)


def _simulate_traffic(eff: Dict[str, Any]) -> Dict[str, Any]:
    vehicle_count = float(eff["vehicle_count"])
    road_cap = float(eff["road_capacity"])
    density = float(eff["traffic_density"])
    base_speed = float(eff["avg_vehicle_speed"])
    signal_sec = float(eff["signal_duration_sec"])
    hour = int(eff["time_of_day_hour"])
    incident_p = float(eff["incident_probability"])

    diurnal = _diurnal_traffic_factor(hour)
    load_ratio = (vehicle_count / road_cap) * (0.68 + 0.48 * density) * (0.72 + 0.38 * diurnal)
    road_utilization_pct = min(160.0, load_ratio * 100.0)

    # Optimal cycle near 45s; excessive or starved cycles add queue penalty
    signal_penalty = abs(signal_sec - 45.0) / 140.0 + (signal_sec / 240.0)
    effective_speed = max(
        6.0,
        base_speed * max(0.24, 1.0 - 0.42 * max(0.0, load_ratio - 0.48) - 0.22 * signal_penalty),
    )

    # Synthetic deterministic corridor speed sample (n=60) for descriptive statistics
    rng = np.random.default_rng(100 + hour)
    speed_std_est = max(2.8, effective_speed * (0.14 + 0.08 * min(1.0, load_ratio)))
    speed_samples = np.clip(rng.normal(effective_speed, speed_std_est, size=60), 4.0, 130.0)
    speed_mean = float(np.mean(speed_samples))
    speed_median = float(np.median(speed_samples))
    # Binned mode (2 km/h bins)
    bins = np.arange(0, 134, 2)
    counts, edges = np.histogram(speed_samples, bins=bins)
    mode_idx = int(np.argmax(counts))
    speed_mode = float((edges[mode_idx] + edges[mode_idx + 1]) / 2.0)
    speed_variance = float(np.var(speed_samples, ddof=1))
    speed_std = float(np.std(speed_samples, ddof=1))

    # Normal tail congestion probability around 78% utilization threshold (sigma = 14%)
    util_sigma = 14.0
    base_cong_p = float(norm.sf(78.0, loc=road_utilization_pct + signal_penalty * 18.0, scale=util_sigma))
    # Combine with binomial incident compounding (at least 1 major corridor incident across 3 segments)
    seg_incident_p = float(1.0 - binom.pmf(0, 3, min(0.95, incident_p * 0.45)))
    congestion_probability = float(np.clip(1.0 - (1.0 - base_cong_p) * (1.0 - 0.45 * seg_incident_p), 0.01, 0.99))
    delay_probability = float(np.clip(1.0 - (1.0 - congestion_probability) * (1.0 - incident_p), 0.01, 0.99))

    # Travel time on 15 km arterial + Webster-inspired signal delay
    signal_delay_min = (signal_sec / 60.0) * (0.42 + 0.55 * congestion_probability) * 2.2
    estimated_travel_time_min = (15.0 / max(5.0, speed_mean)) * 60.0 + signal_delay_min

    # Flow rate (veh/hr)
    traffic_flow_rate_vph = vehicle_count * (speed_mean / 45.0) * 0.28 * (0.75 + 0.35 * diurnal)

    # 24-hour profile + OLS linear regression across hours 0..23
    hours_arr = np.arange(24, dtype=float)
    hourly_flows = []
    hourly_congs = []
    for h in range(24):
        df = _diurnal_traffic_factor(h)
        h_load = (vehicle_count / road_cap) * (0.68 + 0.48 * density) * (0.72 + 0.38 * df)
        h_util = min(160.0, h_load * 100.0)
        h_speed = max(6.0, base_speed * max(0.24, 1.0 - 0.42 * max(0.0, h_load - 0.48) - 0.22 * signal_penalty))
        h_flow = vehicle_count * (h_speed / 45.0) * 0.28 * (0.75 + 0.35 * df)
        h_cong = float(np.clip(norm.sf(78.0, loc=h_util + signal_penalty * 18.0, scale=util_sigma), 0.01, 0.99))
        hourly_flows.append(h_flow)
        hourly_congs.append(h_cong)

    flows_np = np.array(hourly_flows, dtype=float)
    slope, intercept = np.polyfit(hours_arr, flows_np, 1)
    corr_matrix = np.corrcoef(hours_arr, flows_np)
    correlation_r = float(corr_matrix[0, 1]) if not np.isnan(corr_matrix[0, 1]) else 0.0
    predicted_arr = slope * hours_arr + intercept
    predicted_traffic_demand = float(max(0.0, slope * hour + intercept))

    hourly_profile = [
        {
            "hour": f"{h:02d}:00",
            "flow": round(float(hourly_flows[h]), 1),
            "congestion": round(float(hourly_congs[h]) * 100.0, 1),
            "predicted": round(float(max(0.0, predicted_arr[h])), 1),
        }
        for h in range(24)
    ]

    proofs = [
        _make_proof(
            "Road Utilization & Congestion Z-Score",
            "U = (V / C) * (0.68 + 0.48*D) * f(t) * 100;  P(Cong) = 1 - Phi((78 - U_eff) / sigma)",
            {"V": int(vehicle_count), "C": int(road_cap), "D": round(density, 2), "U": round(road_utilization_pct, 1)},
            f"U_eff = {road_utilization_pct + signal_penalty * 18.0:.1f}%, z = (78 - {road_utilization_pct + signal_penalty * 18.0:.1f}) / 14.0",
            f"P(Congestion) = {congestion_probability * 100:.1f}%",
            "Normal-tail exceedance combined with binomial segment incident compounding estimates corridor saturation risk.",
        ),
        _make_proof(
            "Corridor Travel Time & Signal Delay",
            "T = (L / v_mean) * 60 + (S / 60) * (0.42 + 0.55 * P_cong) * 2.2",
            {"L_km": 15.0, "v_mean": round(speed_mean, 1), "signal_sec": round(signal_sec, 1)},
            f"T = (15 / {speed_mean:.1f}) * 60 + {signal_delay_min:.2f}",
            f"{estimated_travel_time_min:.1f} min",
            "Lower mean corridor speed or prolonged signal cycles inflate queue dwell time nonlinearly.",
        ),
        _make_proof(
            "Corridor Speed Dispersion (CLO1)",
            "s^2 = sum((v_i - v_bar)^2) / (n - 1),  s = sqrt(s^2)",
            {"n": 60, "mean": round(speed_mean, 2), "median": round(speed_median, 2), "mode": round(speed_mode, 1)},
            f"s^2 = {speed_variance:.2f}, s = sqrt({speed_variance:.2f})",
            f"s = {speed_std:.2f} km/h",
            "Sample variance quantifies stop-and-go volatility across the 60-vehicle corridor probe sample.",
        ),
        _make_proof(
            "Hourly Flow Linear Regression (CLO3)",
            "y_hat = b1 * hour + b0;  b1 = Cov(h, flow) / Var(h)",
            {"hour": hour, "slope_b1": round(float(slope), 2), "intercept_b0": round(float(intercept), 1)},
            f"y_hat({hour}) = {slope:.2f} * {hour} + {intercept:.1f}",
            f"{predicted_traffic_demand:.0f} vph (r = {correlation_r:.3f})",
            "Ordinary least squares captures diurnal directional drift across the 24-hour urban cycle.",
        ),
        _make_proof(
            "Compound Delay Probability (CLO2)",
            "P(Delay) = 1 - (1 - P(Congestion)) * (1 - P(Incident))",
            {"P_cong": round(congestion_probability, 3), "P_incident": round(incident_p, 3)},
            f"1 - (1 - {congestion_probability:.3f}) * (1 - {incident_p:.3f})",
            f"{delay_probability * 100:.1f}%",
            "Independent union of structural congestion and stochastic traffic incidents yields overall trip delay likelihood.",
        ),
    ]

    return {
        "estimated_travel_time_min": round(estimated_travel_time_min, 2),
        "congestion_probability": round(congestion_probability, 4),
        "traffic_flow_rate_vph": round(traffic_flow_rate_vph, 1),
        "road_utilization_pct": round(road_utilization_pct, 2),
        "predicted_traffic_demand": round(predicted_traffic_demand, 1),
        "delay_probability": round(delay_probability, 4),
        "speed_mean": round(speed_mean, 2),
        "speed_median": round(speed_median, 2),
        "speed_mode": round(speed_mode, 2),
        "speed_variance": round(speed_variance, 2),
        "speed_std": round(speed_std, 2),
        "regression_slope": round(float(slope), 3),
        "regression_intercept": round(float(intercept), 2),
        "correlation_r": round(correlation_r, 4),
        "hourly_profile": hourly_profile,
        "proofs": proofs,
    }


def _simulate_energy(eff: Dict[str, Any]) -> Dict[str, Any]:
    pop = float(eff["population"])
    res_b = float(eff["residential_buildings"])
    com_b = float(eff["commercial_buildings"])
    ind_mw = float(eff["industrial_demand_mw"])
    temp_c = float(eff["temperature_c"])
    ren_pct = float(eff["renewable_pct"])
    cap_mw = float(eff["power_capacity_mw"])

    # Cooling and heating degree demand multiplier
    temp_factor = 1.0 + 0.021 * max(0.0, temp_c - 22.0) + 0.014 * max(0.0, 14.0 - temp_c)
    residential_mw = (res_b * 0.044 + pop * 0.00026) * temp_factor
    commercial_mw = com_b * 0.165 * temp_factor
    total_demand_mw = residential_mw + commercial_mw + ind_mw

    households = max(1.0, pop / 2.8)
    avg_household_kwh_day = (residential_mw * 24000.0) / households

    demand_std_mw = max(18.0, total_demand_mw * (0.075 + 0.0015 * max(0.0, temp_c - 25.0)))

    # Hourly load curve across 24 hours
    hourly_curve = []
    hourly_demands = []
    for h in range(24):
        load_shape = 0.74 + 0.34 * math.exp(-((h - 19.0) / 4.2) ** 2) + 0.16 * math.exp(-((h - 13.0) / 3.5) ** 2)
        h_dem = total_demand_mw * load_shape
        solar_shape = max(0.0, math.sin((h - 6.0) * math.pi / 12.0)) if 6 <= h <= 18 else 0.18
        h_ren = cap_mw * (ren_pct / 100.0) * (0.45 + 0.85 * solar_shape)
        hourly_demands.append(h_dem)
        hourly_curve.append(
            {
                "hour": f"{h:02d}:00",
                "demand": round(h_dem, 1),
                "capacity": round(cap_mw, 1),
                "renewable": round(min(cap_mw, h_ren), 1),
            }
        )

    peak_demand_mw = float(max(hourly_demands))
    renewable_contribution_mw = cap_mw * (ren_pct / 100.0)

    # Shortage probability: P(Demand > Capacity) where Demand ~ Normal(total_demand_mw, demand_std_mw)
    shortage_probability = float(np.clip(1.0 - norm.cdf(cap_mw, loc=total_demand_mw, scale=demand_std_mw), 0.001, 0.999))
    predicted_shortage_mw = max(0.0, peak_demand_mw - cap_mw)

    # 95% Student's t confidence interval across n=24 hourly intervals
    ci_low, ci_high = student_t.interval(
        0.95,
        df=23,
        loc=total_demand_mw,
        scale=demand_std_mw / math.sqrt(24.0),
    )

    proofs = [
        _make_proof(
            "Total Grid Demand Decomposition",
            "D_total = (D_res + D_com) * (1 + 0.021*max(0, T-22) + 0.014*max(0, 14-T)) + D_ind",
            {"res_MW": round(residential_mw, 1), "com_MW": round(commercial_mw, 1), "ind_MW": round(ind_mw, 1), "T_C": round(temp_c, 1)},
            f"D_total = {residential_mw:.1f} + {commercial_mw:.1f} + {ind_mw:.1f}",
            f"{total_demand_mw:.1f} MW",
            "Temperature-adjusted residential and commercial HVAC loads combine with baseload industrial draw.",
        ),
        _make_proof(
            "Grid Shortage Probability (Normal Tail)",
            "P(D > C) = 1 - Phi((C - mu) / sigma)",
            {"C_mw": round(cap_mw, 1), "mu_mw": round(total_demand_mw, 1), "sigma_mw": round(demand_std_mw, 1)},
            f"z = ({cap_mw:.1f} - {total_demand_mw:.1f}) / {demand_std_mw:.1f} = {(cap_mw - total_demand_mw)/demand_std_mw:.2f}",
            f"{shortage_probability * 100:.1f}%",
            "Models stochastic grid overload probability given mean load and ambient volatility sigma.",
        ),
        _make_proof(
            "95% Confidence Interval for Mean Demand (CLO3)",
            "CI_95 = x_bar +/- t_{0.025, df=23} * (s / sqrt(24))",
            {"mean": round(total_demand_mw, 1), "s": round(demand_std_mw, 1), "n": 24},
            f"{total_demand_mw:.1f} +/- 2.069 * ({demand_std_mw:.1f} / 4.899)",
            f"[{ci_low:.1f}, {ci_high:.1f}] MW",
            "Provides 95% interval bounds on expected hourly grid load under stationary weather assumptions.",
        ),
        _make_proof(
            "Average Household Daily Consumption",
            "kWh_hh = (D_res_MW * 24,000) / (Population / 2.8)",
            {"D_res_MW": round(residential_mw, 1), "households": int(households)},
            f"({residential_mw:.1f} * 24000) / {int(households)}",
            f"{avg_household_kwh_day:.2f} kWh/day",
            "Translates aggregate residential megawatts into per-household daily electricity footprint.",
        ),
        _make_proof(
            "Renewable Generation Share",
            "MW_ren = Capacity_MW * (Renewable_% / 100)",
            {"Capacity_MW": round(cap_mw, 1), "Renewable_pct": round(ren_pct, 1)},
            f"{cap_mw:.1f} * ({ren_pct:.1f} / 100)",
            f"{renewable_contribution_mw:.1f} MW",
            "Nominal clean generation capacity offsetting fossil peaker dispatch during daylight hours.",
        ),
    ]

    return {
        "total_demand_mw": round(total_demand_mw, 2),
        "peak_demand_mw": round(peak_demand_mw, 2),
        "avg_household_kwh_day": round(avg_household_kwh_day, 2),
        "shortage_probability": round(shortage_probability, 4),
        "predicted_shortage_mw": round(predicted_shortage_mw, 2),
        "renewable_contribution_mw": round(renewable_contribution_mw, 2),
        "demand_ci_low": round(float(ci_low), 2),
        "demand_ci_high": round(float(ci_high), 2),
        "demand_std_mw": round(demand_std_mw, 2),
        "hourly_curve": hourly_curve,
        "proofs": proofs,
    }


def _simulate_population(
    eff: Dict[str, Any],
    base_energy_mw: float,
    base_water_ml: float,
) -> Dict[str, Any]:
    p0 = float(eff["population"])
    birth = float(eff["birth_rate_per_1000"])
    death = float(eff["death_rate_per_1000"])
    migration = float(eff["migration_rate_per_1000"])
    years = int(eff["forecast_years"])
    housing_cap = int(eff["housing_capacity"])

    net_rate = (birth - death + migration) / 1000.0
    growth_rate_pct = net_rate * 100.0
    sigma_r = 0.0035  # annual demographic uncertainty std dev

    timeline = []
    for yr in range(0, years + 1):
        pop_t = p0 * ((1.0 + net_rate) ** yr)
        # Propagated 95% confidence band around exponential trajectory
        rel_margin = 1.96 * sigma_r * math.sqrt(yr)
        ci_low = max(1000.0, pop_t * (1.0 - rel_margin))
        ci_high = pop_t * (1.0 + rel_margin)
        housing_need = int(round(pop_t / 2.75))
        timeline.append(
            {
                "year": yr,
                "population": int(round(pop_t)),
                "ci_low": int(round(ci_low)),
                "ci_high": int(round(ci_high)),
                "housing_need": housing_need,
            }
        )

    projected_population = timeline[-1]["population"]
    housing_demand_units = timeline[-1]["housing_need"]
    housing_deficit = max(0, housing_demand_units - housing_cap)
    metro_area_km2 = 250.0
    population_density_per_km2 = projected_population / metro_area_km2

    scale_factor = projected_population / max(1.0, p0)
    future_energy_mw = base_energy_mw * (0.35 + 0.65 * scale_factor)
    future_water_ml = base_water_ml * scale_factor

    assumptions = [
        "Constant annual net demographic rate r = (Birth - Death + Migration) / 1000 over the forecast horizon.",
        "Average urban household occupancy fixed at 2.75 residents per dwelling unit.",
        "Metropolitan land footprint fixed at 250 km² for population density computation.",
        "95% confidence band assumes stochastic annual rate volatility sigma_r = 0.35%/yr (random walk uncertainty).",
    ]

    proofs = [
        _make_proof(
            "Net Annual Demographic Growth Rate",
            "r = (Birth_rate - Death_rate + Migration_rate) / 1000",
            {"birth": birth, "death": death, "migration": migration},
            f"({birth:.1f} - {death:.1f} + {migration:.1f}) / 1000",
            f"{growth_rate_pct:.2f}% / yr",
            "Combines natural population balance and net urban migration into compound annual growth rate.",
        ),
        _make_proof(
            "Compound Population Projection",
            "P(t) = P0 * (1 + r)^t",
            {"P0": int(p0), "r": round(net_rate, 5), "t_years": years},
            f"{int(p0):,} * (1 + {net_rate:.5f})^{years}",
            f"{projected_population:,} residents",
            "Projects horizon headcount assuming constant vital and migration rates.",
        ),
        _make_proof(
            "Housing Demand & Deficit",
            "H_need = P(t) / 2.75;  Deficit = max(0, H_need - H_cap)",
            {"P_t": projected_population, "H_cap": housing_cap},
            f"max(0, {housing_demand_units:,} - {housing_cap:,})",
            f"{housing_deficit:,} units deficit",
            "Quantifies dwelling shortfall requiring municipal zoning and multi-family permitting.",
        ),
        _make_proof(
            "95% Horizon Uncertainty Band",
            "CI_95(t) = P(t) * (1 +/- 1.96 * sigma_r * sqrt(t))",
            {"P_t": projected_population, "sigma_r": sigma_r, "t": years},
            f"{projected_population:,} * (1 +/- 1.96 * {sigma_r} * sqrt({years}))",
            f"[{timeline[-1]['ci_low']:,}, {timeline[-1]['ci_high']:,}]",
            "Widening square-root uncertainty envelope reflects compounding variance in multi-year migration.",
        ),
        _make_proof(
            "Projected Utility Scaling",
            "W_future = W_now * (P(t) / P0),  E_future = E_now * (0.35 + 0.65 * P(t)/P0)",
            {"scale": round(scale_factor, 3), "E_now": round(base_energy_mw, 1), "W_now": round(base_water_ml, 1)},
            f"E={base_energy_mw:.1f}*{(0.35+0.65*scale_factor):.3f}, W={base_water_ml:.1f}*{scale_factor:.3f}",
            f"{future_energy_mw:.0f} MW | {future_water_ml:.0f} ML/day",
            "Estimates downstream grid and water capacity expansion needed by forecast year.",
        ),
    ]

    return {
        "projected_population": int(projected_population),
        "growth_rate_pct": round(growth_rate_pct, 3),
        "housing_demand_units": int(housing_demand_units),
        "housing_deficit": int(housing_deficit),
        "population_density_per_km2": round(population_density_per_km2, 1),
        "future_energy_mw": round(future_energy_mw, 2),
        "future_water_ml": round(future_water_ml, 2),
        "timeline": timeline,
        "assumptions": assumptions,
        "proofs": proofs,
    }


def _aqi_category(aqi: float) -> str:
    if aqi <= 50:
        return "Good"
    if aqi <= 100:
        return "Moderate"
    if aqi <= 150:
        return "Unhealthy for Sensitive Groups"
    if aqi <= 200:
        return "Unhealthy"
    if aqi <= 300:
        return "Very Unhealthy"
    return "Hazardous"


def _simulate_environment(eff: Dict[str, Any]) -> Dict[str, Any]:
    veh_count = float(eff["vehicle_count"])
    ind_mw = float(eff["industrial_demand_mw"])
    veh_em = float(eff["vehicle_emissions_factor"])
    ind_em = float(eff["industrial_emissions_factor"])
    green_pct = float(eff["green_space_pct"])
    wind = float(eff["wind_speed_kmh"])
    temp_c = float(eff["temperature_c"])

    veh_contrib = (veh_count / 42000.0) * veh_em * 42.0
    ind_contrib = (ind_mw / 210.0) * ind_em * 36.0
    thermal_inversion = max(0.0, temp_c - 24.0) * 1.15
    wind_dispersion = min(32.0, wind * 1.05)
    green_space_reduction_aqi = green_pct * 0.85

    avg_aqi = max(12.0, 26.0 + veh_contrib + ind_contrib + thermal_inversion - wind_dispersion - green_space_reduction_aqi)
    aqi_std = max(6.0, avg_aqi * 0.145)
    exceed_threshold_prob = float(np.clip(norm.sf(100.0, loc=avg_aqi, scale=aqi_std), 0.001, 0.999))
    aqi_category = _aqi_category(avg_aqi)

    # Normal PDF curve points for distribution plot
    x_min = max(0.0, avg_aqi - 3.2 * aqi_std)
    x_max = max(130.0, avg_aqi + 3.2 * aqi_std)
    x_grid = np.linspace(x_min, x_max, 42)
    pdf_vals = norm.pdf(x_grid, loc=avg_aqi, scale=aqi_std)
    distribution_curve = [
        {
            "x": round(float(xv), 1),
            "pdf": round(float(pv), 6),
            "threshold": bool(xv >= 100.0),
        }
        for xv, pv in zip(x_grid, pdf_vals)
    ]

    # District AQI breakdown & empirical green-space correlation via np.corrcoef
    district_specs = [
        ("Downtown", 1.18, max(3.0, green_pct * 0.45)),
        ("Residential", 0.86, min(65.0, green_pct * 1.05)),
        ("Industrial", 1.42, max(2.0, green_pct * 0.25)),
        ("Commercial", 1.08, max(4.0, green_pct * 0.65)),
        ("Healthcare", 0.78, min(65.0, green_pct * 1.25)),
        ("Green Zone", 0.52, min(75.0, green_pct * 2.15)),
    ]
    district_aqi = []
    green_vec = []
    aqi_vec = []
    for name, mult, d_green in district_specs:
        d_aqi = max(10.0, avg_aqi * mult)
        district_aqi.append({"district": name, "aqi": round(d_aqi, 1), "safe_limit": 100})
        green_vec.append(d_green)
        aqi_vec.append(d_aqi)

    corr_mat = np.corrcoef(np.array(green_vec), np.array(aqi_vec))
    correlation_green_aqi = float(corr_mat[0, 1]) if not np.isnan(corr_mat[0, 1]) else -0.85

    proofs = [
        _make_proof(
            "Gaussian Dispersion Mean AQI",
            "AQI = 26 + E_veh + E_ind + Inversion - Wind_disp - 0.85 * Green_%",
            {"E_veh": round(veh_contrib, 1), "E_ind": round(ind_contrib, 1), "Wind": round(wind_dispersion, 1), "Green_red": round(green_space_reduction_aqi, 1)},
            f"26 + {veh_contrib:.1f} + {ind_contrib:.1f} + {thermal_inversion:.1f} - {wind_dispersion:.1f} - {green_space_reduction_aqi:.1f}",
            f"AQI = {avg_aqi:.1f} ({aqi_category})",
            "Balances vehicular and industrial particulate emissions against wind advection and vegetative scrubbing.",
        ),
        _make_proof(
            "AQI Threshold Exceedance Probability",
            "P(AQI > 100) = 1 - Phi((100 - mu_AQI) / sigma_AQI)",
            {"mu_AQI": round(avg_aqi, 1), "sigma_AQI": round(aqi_std, 1)},
            f"1 - Phi((100 - {avg_aqi:.1f}) / {aqi_std:.1f})",
            f"{exceed_threshold_prob * 100:.1f}%",
            "Normal upper-tail probability of breaching the EPA 100-AQI unhealthy-for-sensitive threshold.",
        ),
        _make_proof(
            "Green Canopy Attenuation",
            "Delta_AQI = 0.85 * Green_Space_%",
            {"Green_Space_%": round(green_pct, 1)},
            f"0.85 * {green_pct:.1f}",
            f"-{green_space_reduction_aqi:.1f} AQI pts",
            "Estimates particulate deposition and microclimate cooling from urban tree cover.",
        ),
        _make_proof(
            "Green-Space vs District AQI Correlation (CLO3)",
            "r = Cov(Green_%, AQI) / (s_Green * s_AQI)",
            {"districts": 6},
            "Pearson r across 6 city zones",
            f"r = {correlation_green_aqi:.3f}",
            "Strong negative correlation confirms vegetative buffer zones exhibit substantially cleaner air.",
        ),
        _make_proof(
            "Normal AQI Dispersion Bounds",
            "Interval_68 = [mu - sigma, mu + sigma]",
            {"mu": round(avg_aqi, 1), "sigma": round(aqi_std, 1)},
            f"[{avg_aqi:.1f} - {aqi_std:.1f}, {avg_aqi:.1f} + {aqi_std:.1f}]",
            f"[{max(0, avg_aqi - aqi_std):.1f}, {avg_aqi + aqi_std:.1f}] AQI",
            "68% of hourly ambient readings fall inside +/-1 standard deviation around mean AQI.",
        ),
    ]

    return {
        "avg_aqi": round(avg_aqi, 2),
        "aqi_std": round(aqi_std, 2),
        "exceed_threshold_prob": round(exceed_threshold_prob, 4),
        "green_space_reduction_aqi": round(green_space_reduction_aqi, 2),
        "aqi_category": aqi_category,
        "distribution_curve": distribution_curve,
        "district_aqi": district_aqi,
        "correlation_green_aqi": round(correlation_green_aqi, 4),
        "proofs": proofs,
    }


def _simulate_water(eff: Dict[str, Any]) -> Dict[str, Any]:
    pop = float(eff["population"])
    per_capita_l = float(eff["daily_water_per_capita_l"])
    reservoir_cap = float(eff["reservoir_capacity_ml"])
    supply_ml = float(eff["water_supply_ml_day"])
    leakage_pct = float(eff["leakage_pct"])
    seasonal = float(eff["seasonal_demand_factor"])
    ind_mw = float(eff["industrial_demand_mw"])

    base_demand_ml = (pop * per_capita_l * seasonal) / 1_000_000.0 + (ind_mw * 0.042)
    total_demand_ml = base_demand_ml * (1.0 + leakage_pct / 100.0)
    effective_supply_ml = supply_ml * (1.0 - 0.10 * (leakage_pct / 100.0))
    supply_demand_diff_ml = effective_supply_ml - total_demand_ml

    demand_std_ml = max(4.0, total_demand_ml * 0.085)
    shortage_probability = float(np.clip(norm.sf(effective_supply_ml, loc=total_demand_ml, scale=demand_std_ml), 0.001, 0.999))

    net_drawdown = max(0.0, total_demand_ml - effective_supply_ml)
    reservoir_depletion_days = 999.0 if net_drawdown <= 0.05 else min(999.0, (reservoir_cap * 0.78) / net_drawdown)
    # Current equilibrium reservoir % after 30-day seasonal swing
    reservoir_level_pct = float(
        np.clip(78.0 + (supply_demand_diff_ml * 30.0 / max(100.0, reservoir_cap)) * 100.0, 5.0, 100.0)
    )

    k_cheb = 2.0
    chebyshev_bound_pct = (1.0 - 1.0 / (k_cheb ** 2)) * 100.0

    months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
    monthly_projection = []
    running_res = reservoir_cap * (reservoir_level_pct / 100.0)
    for idx, m in enumerate(months):
        season_wave = 1.0 + 0.12 * math.sin((idx - 3) * math.pi / 6.0)
        m_dem = total_demand_ml * season_wave
        m_sup = effective_supply_ml * (1.0 - 0.06 * math.sin((idx - 3) * math.pi / 6.0))
        running_res = float(np.clip(running_res + (m_sup - m_dem) * 30.0, 0.0, reservoir_cap))
        monthly_projection.append(
            {
                "month": m,
                "demand": round(m_dem, 1),
                "supply": round(m_sup, 1),
                "reservoir_pct": round((running_res / max(1.0, reservoir_cap)) * 100.0, 1),
            }
        )

    proofs = [
        _make_proof(
            "Leakage-Adjusted Municipal Demand",
            "D_water = (Pop * L_cap * S_factor / 10^6 + 0.042*MW_ind) * (1 + Leak_% / 100)",
            {"Pop": int(pop), "L_cap": round(per_capita_l, 1), "S_factor": round(seasonal, 2), "Leak_%": round(leakage_pct, 1)},
            f"{base_demand_ml:.1f} * (1 + {leakage_pct / 100.0:.3f})",
            f"{total_demand_ml:.1f} ML/day",
            "Incorporates per-capita consumption, industrial cooling, seasonal multiplier, and distribution pipe losses.",
        ),
        _make_proof(
            "Water Shortage Probability",
            "P(D > S_eff) = 1 - Phi((S_eff - mu_D) / sigma_D)",
            {"S_eff": round(effective_supply_ml, 1), "mu_D": round(total_demand_ml, 1), "sigma_D": round(demand_std_ml, 1)},
            f"1 - Phi(({effective_supply_ml:.1f} - {total_demand_ml:.1f}) / {demand_std_ml:.1f})",
            f"{shortage_probability * 100:.1f}%",
            "Quantifies daily risk of demand exceeding treated municipal supply.",
        ),
        _make_proof(
            "Reservoir Depletion Buffer",
            "Days = (0.78 * Cap_res) / max(0, D_water - S_eff)",
            {"Cap_res_ML": round(reservoir_cap, 0), "net_drawdown": round(net_drawdown, 2)},
            f"(0.78 * {reservoir_cap:.0f}) / {net_drawdown:.2f}" if net_drawdown > 0.05 else "Net surplus (>= 0 ML/day)",
            f"{reservoir_depletion_days:.0f} days",
            "Estimates days until critical reserve depletion if deficit persists without inflow recovery.",
        ),
        _make_proof(
            "Chebyshev Distribution-Free Bound (CLO1)",
            "P(|X - mu| < k * sigma) >= 1 - 1 / k^2  (k = 2)",
            {"k": 2, "mu": round(total_demand_ml, 1), "sigma": round(demand_std_ml, 1)},
            f"1 - 1 / 2^2 = 0.75 -> [{total_demand_ml - 2*demand_std_ml:.1f}, {total_demand_ml + 2*demand_std_ml:.1f}] ML",
            f">= {chebyshev_bound_pct:.0f}%",
            "Guarantees at least 75% of daily water demand observations stay within +/-2 SD regardless of skewness.",
        ),
        _make_proof(
            "Supply-Demand Daily Margin",
            "Delta_water = S_eff - D_water",
            {"S_eff": round(effective_supply_ml, 1), "D_water": round(total_demand_ml, 1)},
            f"{effective_supply_ml:.1f} - {total_demand_ml:.1f}",
            f"{supply_demand_diff_ml:+.1f} ML/day",
            "Positive values replenish reservoir storage; negative values require active reserve drawdown.",
        ),
    ]

    return {
        "total_demand_ml": round(total_demand_ml, 2),
        "effective_supply_ml": round(effective_supply_ml, 2),
        "supply_demand_diff_ml": round(supply_demand_diff_ml, 2),
        "shortage_probability": round(shortage_probability, 4),
        "avg_per_capita_l": round(per_capita_l, 1),
        "reservoir_depletion_days": round(reservoir_depletion_days, 1),
        "reservoir_level_pct": round(reservoir_level_pct, 1),
        "chebyshev_bound_pct": round(chebyshev_bound_pct, 1),
        "demand_std_ml": round(demand_std_ml, 2),
        "monthly_projection": monthly_projection,
        "proofs": proofs,
    }


def _simulate_risk(
    eff: Dict[str, Any],
    traffic: Dict[str, Any],
    energy: Dict[str, Any],
    population: Dict[str, Any],
    env: Dict[str, Any],
    water: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Model dependent / conditional urban risk probabilities using Law of Total
    Probability and Bayes' theorem (no naive independence assumption).
    """
    p_cong = float(traffic["congestion_probability"])
    p_energy_base = float(energy["shortage_probability"])
    p_water_base = float(water["shortage_probability"])
    p_aqi_base = float(env["exceed_threshold_prob"])

    # 1. Heat-stress -> Energy Shortage coupling (Total Probability)
    temp_c = float(eff["temperature_c"])
    p_heat = float(np.clip(norm.sf(32.0, loc=temp_c, scale=4.5), 0.02, 0.96))
    p_e_given_heat = float(np.clip(p_energy_base * 1.35 + 0.08, 0.01, 0.99))
    p_e_given_norm = float(np.clip(p_energy_base * 0.85, 0.005, 0.95))
    p_energy_coupled = float(np.clip(p_e_given_heat * p_heat + p_e_given_norm * (1.0 - p_heat), 0.01, 0.99))

    # 2. Traffic Congestion -> High Pollution coupling (Total Probability + Bayes Posterior)
    p_pol_given_cong = float(np.clip(p_aqi_base * 1.30 + 0.10, 0.01, 0.99))
    p_pol_given_free = float(np.clip(p_aqi_base * 0.72, 0.005, 0.95))
    p_pollution_coupled = float(np.clip(p_pol_given_cong * p_cong + p_pol_given_free * (1.0 - p_cong), 0.01, 0.99))
    # Bayes posterior P(Congestion | High Pollution)
    p_cong_given_pol = float(np.clip((p_pol_given_cong * p_cong) / max(1e-6, p_pollution_coupled), 0.01, 0.99))

    # 3. Energy Shortage -> Water Pumping Risk coupling
    p_w_given_e = float(np.clip(p_water_base * 1.40 + 0.12, 0.01, 0.99))
    p_w_given_no_e = float(np.clip(p_water_base * 0.90, 0.005, 0.95))
    p_water_coupled = float(np.clip(p_w_given_e * p_energy_coupled + p_w_given_no_e * (1.0 - p_energy_coupled), 0.01, 0.99))

    # 4. Infrastructure / Housing Stress probability
    deficit_ratio = population["housing_deficit"] / max(1.0, float(eff["housing_capacity"]))
    p_infra_stress = float(np.clip(0.15 * deficit_ratio * 3.2 + (1.0 - water["reservoir_level_pct"] / 100.0) * 0.45, 0.03, 0.97))

    factors = [
        {
            "name": "Traffic Congestion & Incident Risk",
            "probability": round(p_cong, 4),
            "conditional_note": f"Bayes posterior P(Cong | High AQI) = {p_cong_given_pol * 100:.1f}%",
            "weight": 0.24,
        },
        {
            "name": "Heat-Coupled Energy Shortage Risk",
            "probability": round(p_energy_coupled, 4),
            "conditional_note": f"P(E_short | Heat) = {p_e_given_heat * 100:.1f}% with P(Heat) = {p_heat * 100:.1f}%",
            "weight": 0.25,
        },
        {
            "name": "Grid-Coupled Water Supply Risk",
            "probability": round(p_water_coupled, 4),
            "conditional_note": f"P(W_short | E_short) = {p_w_given_e * 100:.1f}% via pump dependency",
            "weight": 0.21,
        },
        {
            "name": "Congestion-Coupled Air Pollution Risk",
            "probability": round(p_pollution_coupled, 4),
            "conditional_note": f"P(AQI>100 | Cong) = {p_pol_given_cong * 100:.1f}% via tailpipe emissions",
            "weight": 0.18,
        },
        {
            "name": "Housing & Infrastructure Strain",
            "probability": round(p_infra_stress, 4),
            "conditional_note": f"Housing deficit {population['housing_deficit']:,} units & {water['reservoir_level_pct']:.0f}% reserve",
            "weight": 0.12,
        },
    ]

    overall_risk_score = float(
        np.clip(sum(f["probability"] * f["weight"] for f in factors) * 100.0, 0.0, 100.0)
    )
    if overall_risk_score < 25.0:
        classification = "Low"
    elif overall_risk_score < 50.0:
        classification = "Moderate"
    elif overall_risk_score < 75.0:
        classification = "High"
    else:
        classification = "Critical"

    most_influential = max(factors, key=lambda f: f["probability"] * f["weight"])["name"]

    probability_tree = [
        {"stage": "Root Trigger", "label": "Heat Stress (T > 32°C)", "probability": round(p_heat, 4)},
        {
            "stage": "Cascade 1",
            "label": "Energy Shortage | Heat Stress",
            "probability": round(p_e_given_heat, 4),
            "conditional_on": "Heat Stress",
        },
        {
            "stage": "Cascade 2",
            "label": "Water Pump Risk | Energy Shortage",
            "probability": round(p_w_given_e, 4),
            "conditional_on": "Energy Shortage",
        },
        {"stage": "Mobility Root", "label": "Traffic Congestion", "probability": round(p_cong, 4)},
        {
            "stage": "Mobility Cascade",
            "label": "AQI > 100 | Traffic Congestion",
            "probability": round(p_pol_given_cong, 4),
            "conditional_on": "Traffic Congestion",
        },
        {
            "stage": "Bayes Posterior",
            "label": "P(Traffic Congestion | AQI > 100)",
            "probability": round(p_cong_given_pol, 4),
            "conditional_on": "AQI > 100",
        },
    ]

    interventions = []
    if p_energy_coupled >= 0.30:
        interventions.append("Deploy peak battery/solar dispatch and demand-response cooling thermostats to cut heat-coupled grid overload.")
    if p_cong >= 0.40:
        interventions.append("Retune arterial signal cycles toward 45s and incentivize off-peak transit to dampen congestion-pollution cascading.")
    if p_water_coupled >= 0.25:
        interventions.append("Install backup power on water booster stations and prioritize main leak repairs to decouple water from grid stress.")
    if p_pollution_coupled >= 0.35:
        interventions.append("Enforce low-emission downtown corridors and expand vegetative green belts to reduce PM/NOx concentration.")
    if not interventions:
        interventions.append("Maintain current preventive reserves and schedule quarterly stress-testing across interdependent utilities.")

    proofs = [
        _make_proof(
            "Law of Total Probability: Energy Shortage",
            "P(E) = P(E|Heat)*P(Heat) + P(E|Normal)*(1 - P(Heat))",
            {"P_Heat": round(p_heat, 3), "P_E_Heat": round(p_e_given_heat, 3), "P_E_Norm": round(p_e_given_norm, 3)},
            f"{p_e_given_heat:.3f}*{p_heat:.3f} + {p_e_given_norm:.3f}*{1-p_heat:.3f}",
            f"P(Energy Risk) = {p_energy_coupled * 100:.1f}%",
            "Captures non-independent amplification of electricity shortages during extreme heat events.",
        ),
        _make_proof(
            "Law of Total Probability: Air Pollution",
            "P(Pol) = P(Pol|Cong)*P(Cong) + P(Pol|Free)*(1 - P(Cong))",
            {"P_Cong": round(p_cong, 3), "P_Pol_Cong": round(p_pol_given_cong, 3), "P_Pol_Free": round(p_pol_given_free, 3)},
            f"{p_pol_given_cong:.3f}*{p_cong:.3f} + {p_pol_given_free:.3f}*{1-p_cong:.3f}",
            f"P(Pollution Risk) = {p_pollution_coupled * 100:.1f}%",
            "Links stop-and-go corridor congestion directly to ambient AQI exceedance.",
        ),
        _make_proof(
            "Bayes' Theorem Posterior Diagnostic",
            "P(Cong | Pol) = [P(Pol | Cong) * P(Cong)] / P(Pol)",
            {"P_Pol_Cong": round(p_pol_given_cong, 3), "P_Cong": round(p_cong, 3), "P_Pol": round(p_pollution_coupled, 3)},
            f"({p_pol_given_cong:.3f} * {p_cong:.3f}) / {p_pollution_coupled:.3f}",
            f"{p_cong_given_pol * 100:.1f}%",
            "Given an observed AQI exceedance, quantifies posterior probability that traffic congestion is a primary contributor.",
        ),
        _make_proof(
            "Cascading Grid-to-Water Dependency",
            "P(W) = P(W|E)*P(E) + P(W|~E)*(1 - P(E))",
            {"P_E": round(p_energy_coupled, 3), "P_W_E": round(p_w_given_e, 3), "P_W_noE": round(p_w_given_no_e, 3)},
            f"{p_w_given_e:.3f}*{p_energy_coupled:.3f} + {p_w_given_no_e:.3f}*{1-p_energy_coupled:.3f}",
            f"P(Water Risk) = {p_water_coupled * 100:.1f}%",
            "Models pumping-station vulnerability when municipal grid reserve margins tighten.",
        ),
        _make_proof(
            "Weighted Composite Urban Risk Score",
            "Risk = 100 * sum(w_i * P_i)",
            {"w_sum": 1.0, "top_driver": most_influential},
            "Weighted sum across 5 coupled urban risk vectors",
            f"{overall_risk_score:.1f}/100 ({classification})",
            "Synthesizes interdependent subsystem failure probabilities into a single governance index.",
        ),
    ]

    return {
        "overall_risk_score": round(overall_risk_score, 2),
        "risk_classification": classification,
        "most_influential_factor": most_influential,
        "factors": factors,
        "probability_tree": probability_tree,
        "interventions": interventions,
        "methodology_note": (
            "Dependent risk model using Law of Total Probability and Bayes' theorem to couple "
            "heat stress -> grid shortages -> water pumping risk, and traffic congestion -> air quality exceedance."
        ),
        "proofs": proofs,
    }


def _compute_city_health(
    params: CityParameters,
    eff: Dict[str, Any],
    traffic: Dict[str, Any],
    energy: Dict[str, Any],
    population: Dict[str, Any],
    env: Dict[str, Any],
    water: Dict[str, Any],
    baseline_health: Optional[float] = None,
) -> Dict[str, Any]:
    raw_w = params.health_weights.model_dump()
    total_w = sum(raw_w.values())
    if total_w <= 0:
        norm_w = {k: 0.2 for k in raw_w}
    else:
        norm_w = {k: round(v / total_w, 4) for k, v in raw_w.items()}

    traffic_score = float(
        np.clip(
            100.0 * (1.0 - 0.62 * traffic["congestion_probability"] - 0.22 * max(0.0, (traffic["road_utilization_pct"] - 75.0) / 100.0)),
            0.0,
            100.0,
        )
    )
    energy_score = float(
        np.clip(
            100.0 * (1.0 - 0.72 * energy["shortage_probability"]) + 8.0 * (eff["renewable_pct"] / 100.0),
            0.0,
            100.0,
        )
    )
    water_score = float(
        np.clip(
            100.0 * (1.0 - 0.72 * water["shortage_probability"]) * (0.84 + 0.16 * min(1.0, water["reservoir_level_pct"] / 100.0)),
            0.0,
            100.0,
        )
    )
    env_score = float(
        np.clip(100.0 * (1.0 - env["avg_aqi"] / 210.0) + 5.0 * (eff["green_space_pct"] / 65.0), 0.0, 100.0)
    )
    deficit_ratio = population["housing_deficit"] / max(1.0, float(eff["housing_capacity"]))
    infra_score = float(
        np.clip(100.0 * (1.0 - 0.55 * min(1.0, deficit_ratio) - 0.35 * (eff["leakage_pct"] / 50.0)), 0.0, 100.0)
    )

    components = {
        "traffic": round(traffic_score, 2),
        "energy": round(energy_score, 2),
        "water": round(water_score, 2),
        "environment": round(env_score, 2),
        "infrastructure": round(infra_score, 2),
    }

    overall_score = round(sum(norm_w[k] * components[k] for k in components), 2)
    baseline_delta = round(overall_score - baseline_health, 2) if baseline_health is not None else 0.0

    sorted_comps = sorted(components.items(), key=lambda kv: kv[1])
    top_drivers = [
        f"Strongest subsystem: {sorted_comps[-1][0].title()} ({sorted_comps[-1][1]:.1f}/100)",
        f"Primary bottleneck: {sorted_comps[0][0].title()} ({sorted_comps[0][1]:.1f}/100)",
        f"Normalized weight lead: {max(norm_w.items(), key=lambda kv: kv[1])[0].title()} ({max(norm_w.values()) * 100:.0f}%)",
    ]

    return {
        "overall_score": overall_score,
        "baseline_delta": baseline_delta,
        "components": components,
        "weights": norm_w,
        "top_drivers": top_drivers,
        "disclaimer": (
            "City Health Score is a custom weighted composite index (weights normalized to 1.0) "
            "constructed from synthetic digital-twin subsystem outputs, not an external municipal benchmark."
        ),
    }


def _compute_district_metrics(
    traffic: Dict[str, Any],
    energy: Dict[str, Any],
    env: Dict[str, Any],
    water: Dict[str, Any],
) -> List[Dict[str, Any]]:
    # Relative multipliers across the 6 CityVerse 3D districts
    specs = [
        ("downtown", "Downtown Core", 1.22, 0.24, 1.18, 0.20, 0.16),
        ("residential", "Residential Belt", 0.88, 0.22, 0.86, 0.28, 0.36),
        ("industrial", "Industrial Park", 0.96, 0.28, 1.42, 0.22, 0.09),
        ("commercial", "Commercial Plaza", 1.14, 0.14, 1.08, 0.15, 0.18),
        ("healthcare", "Healthcare District", 0.82, 0.07, 0.78, 0.09, 0.11),
        ("green_zone", "Green Eco-Zone", 0.48, 0.05, 0.52, 0.06, 0.10),
    ]

    base_cong = float(traffic["congestion_probability"])
    total_mw = float(energy["total_demand_mw"])
    avg_aqi = float(env["avg_aqi"])
    total_water = float(water["total_demand_ml"])

    metrics: List[Dict[str, Any]] = []
    for d_id, name, cong_m, mw_share, aqi_m, water_share, pop_share in specs:
        d_cong = float(np.clip(base_cong * cong_m, 0.03, 0.98))
        d_mw = round(total_mw * mw_share, 1)
        d_aqi = round(max(10.0, avg_aqi * aqi_m), 1)
        d_water = round(total_water * water_share, 2)
        d_risk = round(
            float(
                np.clip(
                    32.0 * d_cong
                    + 28.0 * min(1.0, d_aqi / 160.0)
                    + 22.0 * float(energy["shortage_probability"])
                    + 18.0 * float(water["shortage_probability"]),
                    4.0,
                    98.0,
                )
            ),
            1,
        )
        if d_risk >= 70.0 or d_cong > 0.75 or d_aqi > 125.0:
            status = "critical"
        elif d_risk >= 42.0 or d_cong > 0.48 or d_aqi > 80.0:
            status = "elevated"
        else:
            status = "optimal"

        metrics.append(
            {
                "id": d_id,
                "name": name,
                "traffic_congestion": round(d_cong, 4),
                "energy_demand_mw": d_mw,
                "aqi": d_aqi,
                "water_demand_ml": d_water,
                "population_share": pop_share,
                "risk_score": d_risk,
                "status": status,
            }
        )
    return metrics


def run_full_simulation(
    params: CityParameters,
    baseline_health: Optional[float] = None,
) -> Dict[str, Any]:
    eff, emergency_summary = _apply_emergency_modifiers(params)

    traffic = _simulate_traffic(eff)
    energy = _simulate_energy(eff)
    population = _simulate_population(eff, energy["total_demand_mw"], 0.0)
    env = _simulate_environment(eff)
    water = _simulate_water(eff)
    # Recompute future water accurately with actual simulated water demand
    population = _simulate_population(eff, energy["total_demand_mw"], water["total_demand_ml"])
    risk = _simulate_risk(eff, traffic, energy, population, env, water)
    city_health = _compute_city_health(params, eff, traffic, energy, population, env, water, baseline_health)
    district_metrics = _compute_district_metrics(traffic, energy, env, water)

    result: Dict[str, Any] = {
        "run_id": f"sim-{uuid.uuid4().hex[:12]}",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "is_synthetic_disclaimer": (
            "Synthetic Urban Digital Twin Simulation: All telemetry, projections, and probability "
            "distributions are generated mathematically from user parameters and seeded synthetic distributions."
        ),
        "parameters": params.model_dump(),
        "traffic": traffic,
        "energy": energy,
        "population": population,
        "environment": env,
        "water": water,
        "risk": risk,
        "city_health": city_health,
        "decisions": [],
        "district_metrics": district_metrics,
        "emergency_impact_summary": emergency_summary,
    }
    result["decisions"] = generate_statistical_insights(result)
    return to_py(result)


def summarize_simulation(params: CityParameters) -> Dict[str, Any]:
    sim = run_full_simulation(params)
    return {
        "city_health_score": sim["city_health"]["overall_score"],
        "overall_risk_score": sim["risk"]["overall_risk_score"],
        "congestion_probability": sim["traffic"]["congestion_probability"],
        "energy_shortage_probability": sim["energy"]["shortage_probability"],
        "water_shortage_probability": sim["water"]["shortage_probability"],
        "avg_aqi": sim["environment"]["avg_aqi"],
        "total_demand_mw": sim["energy"]["total_demand_mw"],
        "total_water_ml": sim["water"]["total_demand_ml"],
    }


def compare_traffic_signal(
    params: CityParameters,
    alternative_signal_duration_sec: float,
) -> Dict[str, Any]:
    eff_cur, _ = _apply_emergency_modifiers(params)
    alt_params = params.model_copy(update={"signal_duration_sec": alternative_signal_duration_sec})
    eff_alt, _ = _apply_emergency_modifiers(alt_params)

    cur_traffic = _simulate_traffic(eff_cur)
    alt_traffic = _simulate_traffic(eff_alt)

    cong_delta = round((alt_traffic["congestion_probability"] - cur_traffic["congestion_probability"]) * 100.0, 2)
    tt_delta = round(alt_traffic["estimated_travel_time_min"] - cur_traffic["estimated_travel_time_min"], 2)
    flow_delta = round(alt_traffic["traffic_flow_rate_vph"] - cur_traffic["traffic_flow_rate_vph"], 1)

    if tt_delta < -0.2 or cong_delta < -0.5:
        reasoning = (
            f"Switching signal cycle from {params.signal_duration_sec:.0f}s to {alternative_signal_duration_sec:.0f}s "
            f"reduces queue penalty, lowering congestion probability by {abs(cong_delta):.1f} percentage points "
            f"and cutting corridor travel time by {abs(tt_delta):.2f} min."
        )
    elif tt_delta > 0.2 or cong_delta > 0.5:
        reasoning = (
            f"Increasing/shifting cycle to {alternative_signal_duration_sec:.0f}s moves away from the 45s optimal "
            f"equilibrium, raising travel time by +{tt_delta:.2f} min and congestion risk by +{cong_delta:.1f} pts."
        )
    else:
        reasoning = (
            f"Both {params.signal_duration_sec:.0f}s and {alternative_signal_duration_sec:.0f}s signal timings "
            f"yield comparable arterial throughput ({flow_delta:+.1f} vph difference)."
        )

    return to_py(
        {
            "current": {
                "signal_duration_sec": float(params.signal_duration_sec),
                "congestion_probability": cur_traffic["congestion_probability"],
                "estimated_travel_time_min": cur_traffic["estimated_travel_time_min"],
                "traffic_flow_rate_vph": cur_traffic["traffic_flow_rate_vph"],
                "delay_probability": cur_traffic["delay_probability"],
            },
            "alternative": {
                "signal_duration_sec": float(alternative_signal_duration_sec),
                "congestion_probability": alt_traffic["congestion_probability"],
                "estimated_travel_time_min": alt_traffic["estimated_travel_time_min"],
                "traffic_flow_rate_vph": alt_traffic["traffic_flow_rate_vph"],
                "delay_probability": alt_traffic["delay_probability"],
            },
            "deltas": {
                "congestion_change_pct_pts": cong_delta,
                "travel_time_change_min": tt_delta,
                "flow_change_vph": flow_delta,
            },
            "reasoning": reasoning,
            "proofs": alt_traffic["proofs"],
        }
    )
