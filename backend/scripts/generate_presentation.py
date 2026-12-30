"""Generate the CityVerse PowerPoint presentation (.pptx) styled in the website's Warm Ivory, Black, Burnt Orange & Crimson Red theme using real simulation & statistical outputs."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN
from pptx.util import Inches, Pt

ROOT = Path(__file__).resolve().parents[2]
BACKEND_DIR = ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.models.schemas import CityParameters
from app.simulations.engine import compare_traffic_signal, run_full_simulation
from app.statistics.clo1_descriptive import compute_clo1
from app.statistics.clo2_probability import compute_clo2
from app.statistics.clo3_inference import compute_clo3
from app.statistics.clt_simulator import run_clt_simulation

# Website theme palette
IVORY_BG = RGBColor(0xF9, 0xF3, 0xE6)       # #F9F3E6
CREAM_SOFT = RGBColor(0xF4, 0xEC, 0xDC)     # #F4ECDC
CARD_BG = RGBColor(0xFF, 0xFD, 0xF8)        # #FFFDF8
BORDER_WARM = RGBColor(0xDF, 0xD4, 0xBE)    # #DFD4BE
INK_BLACK = RGBColor(0x18, 0x18, 0x1B)      # #18181B
INK_DARK = RGBColor(0x1C, 0x19, 0x17)       # #1C1917
INK_MUTED = RGBColor(0x57, 0x53, 0x4E)      # #57534E
BURNT_ORANGE = RGBColor(0xEA, 0x58, 0x0C)   # #EA580C
DEEP_ORANGE = RGBColor(0xC2, 0x41, 0x0C)    # #C2410C
CRIMSON_RED = RGBColor(0xDC, 0x26, 0x26)    # #DC2626
EMERALD = RGBColor(0x04, 0x78, 0x57)        # #047857
AMBER = RGBColor(0xB4, 0x53, 0x09)          # #B45309
WHITE = RGBColor(0xFF, 0xFF, 0xFF)

CHART_DIR = ROOT / "backend" / "_ppt_charts"
CHART_DIR.mkdir(parents=True, exist_ok=True)


def set_bg(slide, color: RGBColor = IVORY_BG) -> None:
    bg = slide.background
    fill = bg.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_rect(
    slide,
    left: float,
    top: float,
    width: float,
    height: float,
    fill_color: RGBColor,
    line_color: RGBColor | None = None,
    line_pt: float = 1.0,
    rounded: bool = True,
):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE
    shp = slide.shapes.add_shape(
        shape_type, Inches(left), Inches(top), Inches(width), Inches(height)
    )
    if rounded:
        try:
            shp.adjustments[0] = 0.06
        except Exception:
            pass
    shp.fill.solid()
    shp.fill.fore_color.rgb = fill_color
    if line_color is not None:
        shp.line.color.rgb = line_color
        shp.line.width = Pt(line_pt)
    else:
        shp.line.fill.background()
    return shp


def add_textbox(
    slide,
    left: float,
    top: float,
    width: float,
    height: float,
    text: str,
    font_size: int = 12,
    bold: bool = False,
    color: RGBColor = INK_DARK,
    align=PP_ALIGN.LEFT,
    font_name: str = "Calibri",
):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    p = tf.paragraphs[0]
    p.alignment = align
    run = p.add_run()
    run.text = text
    run.font.name = font_name
    run.font.size = Pt(font_size)
    run.font.bold = bold
    run.font.color.rgb = color
    return tb


def add_bullets(
    slide,
    left: float,
    top: float,
    width: float,
    height: float,
    items: list[tuple[str, str]],
    font_size: int = 11.5,
    title_color: RGBColor = DEEP_ORANGE,
    body_color: RGBColor = INK_DARK,
):
    tb = slide.shapes.add_textbox(Inches(left), Inches(top), Inches(width), Inches(height))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = Inches(0.04)
    tf.margin_right = Inches(0.04)
    tf.margin_top = Inches(0.02)
    tf.margin_bottom = Inches(0.02)
    for idx, (head, body) in enumerate(items):
        p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
        p.space_after = Pt(6)
        r_dot = p.add_run()
        r_dot.text = "▪ "
        r_dot.font.name = "Calibri"
        r_dot.font.size = Pt(font_size)
        r_dot.font.bold = True
        r_dot.font.color.rgb = CRIMSON_RED

        if head:
            r_h = p.add_run()
            r_h.text = f"{head}: "
            r_h.font.name = "Calibri"
            r_h.font.size = Pt(font_size)
            r_h.font.bold = True
            r_h.font.color.rgb = title_color

        r_b = p.add_run()
        r_b.text = body
        r_b.font.name = "Calibri"
        r_b.font.size = Pt(font_size)
        r_b.font.color.rgb = body_color
    return tb


def add_chrome(slide, slide_num: int, total: int, badge: str, title: str, subtitle: str) -> None:
    set_bg(slide, IVORY_BG)
    # Top tricolor accent bar: Black -> Burnt Orange -> Crimson Red
    add_rect(slide, 0, 0, 5.2, 0.08, INK_BLACK, rounded=False)
    add_rect(slide, 5.2, 0, 4.4, 0.08, BURNT_ORANGE, rounded=False)
    add_rect(slide, 9.6, 0, 3.733, 0.08, CRIMSON_RED, rounded=False)

    # Section pill badge
    pill = add_rect(slide, 0.55, 0.25, 2.55, 0.30, CREAM_SOFT, BORDER_WARM, 1.0)
    tf = pill.text_frame
    tf.vertical_anchor = MSO_ANCHOR.MIDDLE
    p = tf.paragraphs[0]
    p.alignment = PP_ALIGN.CENTER
    r = p.add_run()
    r.text = badge.upper()
    r.font.name = "Calibri"
    r.font.size = Pt(9.5)
    r.font.bold = True
    r.font.color.rgb = DEEP_ORANGE

    # Title & subtitle
    add_textbox(slide, 0.55, 0.60, 12.2, 0.48, title, font_size=24, bold=True, color=INK_BLACK)
    add_textbox(slide, 0.55, 1.07, 12.2, 0.32, subtitle, font_size=12, color=INK_MUTED)

    # Subtle divider
    add_rect(slide, 0.55, 1.43, 12.23, 0.015, BORDER_WARM, rounded=False)

    # Footer
    add_rect(slide, 0.55, 7.05, 12.23, 0.012, BORDER_WARM, rounded=False)
    add_textbox(
        slide,
        0.55,
        7.10,
        8.5,
        0.30,
        "CityVerse — Smart City Statistical Digital Twin  |  Warm Ivory Edition",
        font_size=9.5,
        color=INK_MUTED,
    )
    add_textbox(
        slide,
        10.8,
        7.10,
        1.98,
        0.30,
        f"Slide {slide_num} / {total}",
        font_size=9.5,
        bold=True,
        color=DEEP_ORANGE,
        align=PP_ALIGN.RIGHT,
    )


def add_kpi_card(
    slide,
    left: float,
    top: float,
    width: float,
    height: float,
    label: str,
    value: str,
    sub: str,
    accent: RGBColor = BURNT_ORANGE,
) -> None:
    add_rect(slide, left, top, width, height, CARD_BG, BORDER_WARM, 1.0)
    add_rect(slide, left, top, 0.07, height, accent, rounded=False)
    add_textbox(slide, left + 0.16, top + 0.10, width - 0.24, 0.24, label, font_size=10, bold=True, color=INK_MUTED)
    add_textbox(slide, left + 0.16, top + 0.34, width - 0.24, 0.38, value, font_size=20, bold=True, color=accent)
    add_textbox(slide, left + 0.16, top + 0.74, width - 0.24, 0.26, sub, font_size=9.5, color=INK_MUTED)


def style_ax(ax, title: str, xlabel: str = "", ylabel: str = "") -> None:
    ax.set_facecolor("#FFFDF8")
    ax.set_title(title, fontsize=10.5, fontweight="bold", color="#18181B", pad=8)
    if xlabel:
        ax.set_xlabel(xlabel, fontsize=9, color="#57534E")
    if ylabel:
        ax.set_ylabel(ylabel, fontsize=9, color="#57534E")
    ax.tick_params(colors="#57534E", labelsize=8.5)
    for spine in ("top", "right"):
        ax.spines[spine].set_visible(False)
    for spine in ("left", "bottom"):
        ax.spines[spine].set_color("#DFD4BE")
    ax.grid(True, linestyle="--", alpha=0.45, color="#DFD4BE")


def build_charts(sim: dict, clo1: dict, clo2_binom: dict, clo3_t: dict, clt_n5: dict, clt_n30: dict, scenarios_cmp: list[dict]) -> dict[str, Path]:
    plt.rcParams["font.family"] = "DejaVu Sans"
    paths: dict[str, Path] = {}

    # 1. City Health Subsystem Bar Chart
    fig, ax = plt.subplots(figsize=(5.8, 3.3), dpi=220)
    fig.patch.set_facecolor("#FFFDF8")
    comps = sim["city_health"]["components"]
    labels = ["Traffic", "Energy", "Water", "Environment", "Infrastructure"]
    vals = [comps["traffic"], comps["energy"], comps["water"], comps["environment"], comps["infrastructure"]]
    bar_colors = ["#18181B", "#EA580C", "#C2410C", "#047857", "#DC2626"]
    bars = ax.barh(labels[::-1], vals[::-1], color=bar_colors[::-1], height=0.55)
    ax.set_xlim(0, 108)
    style_ax(ax, f"City Health Subsystems (Overall: {sim['city_health']['overall_score']:.1f}/100)", "Normalized Score (0-100)")
    for b, v in zip(bars, vals[::-1]):
        ax.text(v + 1.5, b.get_y() + b.get_height() / 2, f"{v:.1f}", va="center", fontsize=8.5, fontweight="bold", color="#1C1917")
    fig.tight_layout()
    p1 = CHART_DIR / "health_components.png"
    fig.savefig(p1, dpi=220)
    plt.close(fig)
    paths["health"] = p1

    # 2. 24-Hour Energy Demand vs Capacity
    fig, ax = plt.subplots(figsize=(6.0, 3.2), dpi=220)
    fig.patch.set_facecolor("#FFFDF8")
    hrs = [int(h["hour"].split(":")[0]) for h in sim["energy"]["hourly_curve"]]
    dem = [h["demand"] for h in sim["energy"]["hourly_curve"]]
    cap = [h["capacity"] for h in sim["energy"]["hourly_curve"]]
    ren = [h["renewable"] for h in sim["energy"]["hourly_curve"]]
    ax.plot(hrs, dem, color="#EA580C", linewidth=2.3, label="Demand (MW)")
    ax.plot(hrs, cap, color="#18181B", linestyle="--", linewidth=2.0, label="Grid Capacity (MW)")
    ax.fill_between(hrs, 0, ren, color="#047857", alpha=0.22, label="Renewables (MW)")
    style_ax(ax, "24-Hour Electricity Demand vs Grid Capacity", "Hour of Day", "Power (MW)")
    ax.legend(fontsize=8, frameon=True, facecolor="#FFFDF8", edgecolor="#DFD4BE")
    fig.tight_layout()
    p2 = CHART_DIR / "energy_24h.png"
    fig.savefig(p2, dpi=220)
    plt.close(fig)
    paths["energy"] = p2

    # 3. Population Forecast with 95% CI Band
    fig, ax = plt.subplots(figsize=(6.0, 3.2), dpi=220)
    fig.patch.set_facecolor("#FFFDF8")
    tl = sim["population"]["timeline"]
    yrs = [t["year"] for t in tl]
    pop_k = [t["population"] / 1000 for t in tl]
    low_k = [t["ci_low"] / 1000 for t in tl]
    hi_k = [t["ci_high"] / 1000 for t in tl]
    ax.fill_between(yrs, low_k, hi_k, color="#EA580C", alpha=0.18, label="95% Confidence Band")
    ax.plot(yrs, pop_k, color="#18181B", marker="o", markersize=3.5, linewidth=2.2, label="Projected Pop (k)")
    style_ax(ax, "10-Year Population Projection with 95% CI Envelope", "Forecast Year", "Population (Thousands)")
    ax.legend(fontsize=8, frameon=True, facecolor="#FFFDF8", edgecolor="#DFD4BE")
    fig.tight_layout()
    p3 = CHART_DIR / "population_ci.png"
    fig.savefig(p3, dpi=220)
    plt.close(fig)
    paths["population"] = p3

    # 4. District Risk Comparison
    fig, ax = plt.subplots(figsize=(6.0, 3.3), dpi=220)
    fig.patch.set_facecolor("#FFFDF8")
    dms = sim["district_metrics"]
    dnames = [d["name"].replace(" District", "").replace(" Core", "") for d in dms]
    drisk = [d["risk_score"] for d in dms]
    dcols = ["#DC2626" if r >= 60 else "#EA580C" if r >= 35 else "#047857" for r in drisk]
    bars = ax.bar(dnames, drisk, color=dcols, width=0.52)
    ax.axhline(50, color="#DC2626", linestyle=":", linewidth=1.3, label="High Risk Threshold (50)")
    ax.set_ylim(0, max(75, max(drisk) + 12))
    style_ax(ax, f"District Risk Index (City Composite: {sim['risk']['overall_risk_score']:.1f}/100)", "", "Risk Score (0-100)")
    plt.xticks(rotation=15, fontsize=8)
    for b, v in zip(bars, drisk):
        ax.text(b.get_x() + b.get_width() / 2, v + 1.5, f"{v:.1f}", ha="center", fontsize=8, fontweight="bold", color="#1C1917")
    ax.legend(fontsize=8, frameon=True, facecolor="#FFFDF8", edgecolor="#DFD4BE")
    fig.tight_layout()
    p4 = CHART_DIR / "district_risk.png"
    fig.savefig(p4, dpi=220)
    plt.close(fig)
    paths["risk"] = p4

    # 5. CLO-1 Histogram
    fig, ax = plt.subplots(figsize=(5.8, 3.2), dpi=220)
    fig.patch.set_facecolor("#FFFDF8")
    hist = clo1["histogram"]
    bins = [h["bin"] for h in hist]
    cnts = [h["count"] for h in hist]
    ax.bar(range(len(bins)), cnts, color="#EA580C", edgecolor="#18181B", linewidth=0.5)
    step = max(1, len(bins) // 5)
    ax.set_xticks(range(0, len(bins), step))
    ax.set_xticklabels([bins[i] for i in range(0, len(bins), step)], rotation=18, fontsize=7.5)
    style_ax(ax, "CLO-1 Histogram (Synthetic PM2.5 / AQI Sample)", "Bin Interval", "Frequency")
    fig.tight_layout()
    p5 = CHART_DIR / "clo1_hist.png"
    fig.savefig(p5, dpi=220)
    plt.close(fig)
    paths["clo1"] = p5

    # 6. CLO-2 Theoretical vs Monte Carlo Binomial PMF
    fig, ax = plt.subplots(figsize=(5.8, 3.2), dpi=220)
    fig.patch.set_facecolor("#FFFDF8")
    pts = clo2_binom["pmf_cdf_data"]
    xs = np.array([p["x"] for p in pts])
    theo = np.array([p["pmf"] for p in pts])
    emp = np.array([p.get("empirical_pmf", 0.0) for p in pts])
    ax.bar(xs - 0.18, theo, width=0.36, color="#18181B", label="Theoretical Binomial PMF")
    ax.bar(xs + 0.18, emp, width=0.36, color="#EA580C", label="Monte Carlo (5,000 trials)")
    style_ax(ax, "CLO-2 Binomial(n=12, p=0.35): Exact vs Monte Carlo", "k Successes", "Probability")
    ax.legend(fontsize=8, frameon=True, facecolor="#FFFDF8", edgecolor="#DFD4BE")
    fig.tight_layout()
    p6 = CHART_DIR / "clo2_mc.png"
    fig.savefig(p6, dpi=220)
    plt.close(fig)
    paths["clo2"] = p6

    # 7. CLO-3 + CLT Convergence Chart
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(6.3, 3.15), dpi=220)
    fig.patch.set_facecolor("#FFFDF8")
    c_pts = clo3_t["curve_data"]
    cx = np.array([p["x"] for p in c_pts])
    cpdf = np.array([p["pdf"] for p in c_pts])
    crej = np.array([bool(p["is_rejection"]) for p in c_pts])
    ax1.plot(cx, cpdf, color="#18181B", linewidth=1.8)
    ax1.fill_between(cx, 0, cpdf, where=crej, color="#DC2626", alpha=0.55, label="Rejection Region")
    ax1.fill_between(cx, 0, cpdf, where=~crej, color="#EA580C", alpha=0.14)
    style_ax(ax1, "CLO-3 One-Sample t-Test", "t-statistic", "Density")
    ax1.legend(fontsize=7.5, frameon=True, facecolor="#FFFDF8", edgecolor="#DFD4BE")

    sh5 = clt_n5["sampling_histogram"]
    sh30 = clt_n30["sampling_histogram"]
    x5 = [0.5 * (b["bin_start"] + b["bin_end"]) for b in sh5]
    d5 = [b["empirical_density"] for b in sh5]
    x30 = [0.5 * (b["bin_start"] + b["bin_end"]) for b in sh30]
    d30 = [b["empirical_density"] for b in sh30]
    ax2.plot(x5, d5, color="#B45309", linewidth=1.8, linestyle="--", label="n = 5 (Skewed)")
    ax2.plot(x30, d30, color="#DC2626", linewidth=2.2, label="n = 30 (Normal CLT)")
    style_ax(ax2, "CLT Sampling Convergence", "Sample Mean", "Density")
    ax2.legend(fontsize=7.5, frameon=True, facecolor="#FFFDF8", edgecolor="#DFD4BE")
    fig.tight_layout()
    p7 = CHART_DIR / "clo3_clt.png"
    fig.savefig(p7, dpi=220)
    plt.close(fig)
    paths["clo3_clt"] = p7

    # 8. What-If Scenario Comparison Chart
    fig, ax = plt.subplots(figsize=(5.8, 3.15), dpi=220)
    fig.patch.set_facecolor("#FFFDF8")
    names = [s["name"] for s in scenarios_cmp]
    healths = [s["health"] for s in scenarios_cmp]
    risks = [s["risk"] for s in scenarios_cmp]
    idx = np.arange(len(names))
    ax.bar(idx - 0.18, healths, width=0.36, color="#047857", label="City Health (0-100)")
    ax.bar(idx + 0.18, risks, width=0.36, color="#DC2626", label="Overall Risk (0-100)")
    ax.set_xticks(idx)
    ax.set_xticklabels(names, fontsize=8.5)
    ax.set_ylim(0, 105)
    style_ax(ax, "What-If Scenario Comparison", "", "Index (0-100)")
    ax.legend(fontsize=8, frameon=True, facecolor="#FFFDF8", edgecolor="#DFD4BE")
    fig.tight_layout()
    p8 = CHART_DIR / "scenarios.png"
    fig.savefig(p8, dpi=220)
    plt.close(fig)
    paths["scenarios"] = p8

    return paths


def main() -> None:
    # Run real backend computations
    base_params = CityParameters()
    sim = run_full_simulation(base_params)
    sig_cmp = compare_traffic_signal(base_params, 65.0)

    sample_aqi = [62, 68, 71, 65, 74, 80, 77, 69, 64, 72, 75, 83, 88, 71, 66, 70, 79, 84, 92, 67]
    clo1 = compute_clo1(sample_aqi, target_value=84.0, chebyshev_k=2.0)
    clo2_binom = compute_clo2("binomial", {"n": 12, "p": 0.35, "k": 5}, monte_carlo_trials=5000, seed=42)
    clo2_bayes = compute_clo2("bayes", {"p_a": 0.25, "p_b_given_a": 0.80, "p_b_given_not_a": 0.15}, monte_carlo_trials=5000, seed=42)
    clo3_t = compute_clo3("t_test", alpha=0.05, alternative="two-sided", values=sample_aqi, hypothesized_mean=68.0)
    clt_n5 = run_clt_simulation("exponential", param1=2.0, param2=10.0, sample_size=5, num_samples=400, seed=42)
    clt_n30 = run_clt_simulation("exponential", param1=2.0, param2=10.0, sample_size=30, num_samples=400, seed=42)

    green_params = CityParameters(renewable_pct=60.0, green_space_pct=39.0, industrial_emissions_factor=0.75)
    stress_params = CityParameters(population=780000, traffic_density=1.05, temperature_c=34.0, power_capacity_mw=720.0)
    sim_green = run_full_simulation(green_params, baseline_health=sim["city_health"]["overall_score"])
    sim_stress = run_full_simulation(stress_params, baseline_health=sim["city_health"]["overall_score"])

    scenarios_cmp = [
        {"name": "Baseline", "health": sim["city_health"]["overall_score"], "risk": sim["risk"]["overall_risk_score"]},
        {"name": "Green + Renewables", "health": sim_green["city_health"]["overall_score"], "risk": sim_green["risk"]["overall_risk_score"]},
        {"name": "High-Growth Stress", "health": sim_stress["city_health"]["overall_score"], "risk": sim_stress["risk"]["overall_risk_score"]},
    ]

    charts = build_charts(sim, clo1, clo2_binom, clo3_t, clt_n5, clt_n30, scenarios_cmp)

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]
    total_slides = 12

    # ================= SLIDE 1: COVER =================
    s1 = prs.slides.add_slide(blank)
    set_bg(s1, IVORY_BG)
    add_rect(s1, 0, 0, 5.2, 0.12, INK_BLACK, rounded=False)
    add_rect(s1, 5.2, 0, 4.4, 0.12, BURNT_ORANGE, rounded=False)
    add_rect(s1, 9.6, 0, 3.733, 0.12, CRIMSON_RED, rounded=False)

    # Right architectural showcase panel with real Burj Khalifa
    add_rect(s1, 9.55, 0.45, 3.25, 5.45, CREAM_SOFT, BORDER_WARM, 1.2)
    burj_path = ROOT / "frontend" / "public" / "images" / "burj-khalifa.png"
    if burj_path.exists():
        s1.shapes.add_picture(str(burj_path), Inches(10.78), Inches(0.54), height=Inches(4.92))
    add_textbox(
        s1,
        9.70,
        5.55,
        2.95,
        0.28,
        "Downtown Twin Landmark (2x Scale)",
        font_size=9.5,
        bold=True,
        color=DEEP_ORANGE,
        align=PP_ALIGN.CENTER,
    )

    badge1 = add_rect(s1, 0.65, 0.65, 4.05, 0.36, CARD_BG, BORDER_WARM, 1.0)
    tfb = badge1.text_frame
    tfb.vertical_anchor = MSO_ANCHOR.MIDDLE
    pb = tfb.paragraphs[0]
    pb.alignment = PP_ALIGN.CENTER
    rb = pb.add_run()
    rb.text = "STATISTICS SEMESTER PROJECT  •  DIGITAL TWIN"
    rb.font.name = "Calibri"
    rb.font.size = Pt(10)
    rb.font.bold = True
    rb.font.color.rgb = DEEP_ORANGE

    add_textbox(s1, 0.65, 1.22, 8.5, 0.48, "CityVerse", font_size=28, bold=True, color=BURNT_ORANGE)
    add_textbox(
        s1,
        0.65,
        1.72,
        8.6,
        1.55,
        "A Smarter City Starts\nWith Statistics.",
        font_size=44,
        bold=True,
        color=INK_BLACK,
    )
    add_textbox(
        s1,
        0.65,
        3.42,
        8.3,
        0.75,
        "CityVerse – Intelligent Smart City Digital Twin Using Probability and Statistical Analysis.\nSimulate. Analyze. Predict. Optimize.",
        font_size=14.5,
        color=INK_MUTED,
    )

    # CTA pill strip
    cta = add_rect(s1, 0.65, 4.35, 3.65, 0.52, INK_BLACK, BURNT_ORANGE, 1.4)
    tfc = cta.text_frame
    tfc.vertical_anchor = MSO_ANCHOR.MIDDLE
    pc = tfc.paragraphs[0]
    pc.alignment = PP_ALIGN.CENTER
    rc = pc.add_run()
    rc.text = "Live App: city-verse-eight.vercel.app"
    rc.font.name = "Calibri"
    rc.font.size = Pt(11.5)
    rc.font.bold = True
    rc.font.color.rgb = WHITE

    # Bottom 5 KPI strip
    kpis = [
        ("City Population", f"{base_params.population:,}", "Baseline Synthetic", INK_BLACK),
        ("Active Vehicles", f"{base_params.vehicle_count:,}", "Road Telemetry", BURNT_ORANGE),
        ("Energy Demand", f"{sim['energy']['total_demand_mw']:.1f} MW", "Grid Load Mean", DEEP_ORANGE),
        ("Air Quality Index", f"{sim['environment']['avg_aqi']:.1f} AQI", sim["environment"]["aqi_category"], EMERALD),
        ("City Health Score", f"{sim['city_health']['overall_score']:.1f}/100", "Weighted Index", CRIMSON_RED),
    ]
    for i, (lbl, val, sub, col) in enumerate(kpis):
        add_kpi_card(s1, 0.65 + i * 2.45, 6.08, 2.30, 1.05, lbl, val, sub, col)

    # ================= SLIDE 2: VISION & PROBLEM STATEMENT =================
    s2 = prs.slides.add_slide(blank)
    add_chrome(
        s2,
        2,
        total_slides,
        "Project Vision",
        "Transforming Urban Planning With Applied Statistics",
        "Why static tables fail modern cities—and how a statistical digital twin solves urban risk.",
    )
    add_rect(s2, 0.55, 1.70, 5.95, 5.05, CARD_BG, BORDER_WARM, 1.0)
    add_rect(s2, 0.55, 1.70, 5.95, 0.42, INK_BLACK, rounded=False)
    add_textbox(s2, 0.72, 1.76, 5.6, 0.30, "Urban Planning Challenges", font_size=13, bold=True, color=WHITE)
    add_bullets(
        s2,
        0.72,
        2.28,
        5.6,
        4.25,
        [
            ("Coupled Systems", "Traffic spikes elevate air pollution, heatwaves drive peak grid shortages, and grid outages impair water pumping."),
            ("Static Guesswork", "Traditional spreadsheets ignore probability distributions, variance, and confidence intervals."),
            ("No Safe Sandbox", "Planners cannot test a +20% population surge or drought in the physical city before acting."),
            ("Black-Box Claims", "Decision makers need transparent formulas, substitutions, and hypothesis tests—not opaque guesses."),
        ],
        font_size=12,
    )

    add_rect(s2, 6.80, 1.70, 5.98, 5.05, CARD_BG, BORDER_WARM, 1.0)
    add_rect(s2, 6.80, 1.70, 5.98, 0.42, BURNT_ORANGE, rounded=False)
    add_textbox(s2, 6.97, 1.76, 5.6, 0.30, "The CityVerse Solution", font_size=13, bold=True, color=WHITE)
    add_bullets(
        s2,
        6.97,
        2.28,
        5.6,
        4.25,
        [
            ("Interactive 3D Twin", "6 spatial districts with real-time congestion roads, moving vehicles, water tanks, power grids, and 22 clickable landmarks."),
            ("Real Statistical Math", "Powered by Python NumPy & SciPy—returning exact formulas, substitutions, p-values, and interpretations."),
            ("Complete Syllabus Lab", "Dedicated CLO-1, CLO-2, CLO-3 & live Central Limit Theorem simulator with random sampling."),
            ("Zero Paid APIs", "100% self-contained FastAPI + SQLite + ReportLab PDF engine deployed live on Vercel."),
        ],
        font_size=12,
    )

    # ================= SLIDE 3: ARCHITECTURE & TECH STACK =================
    s3 = prs.slides.add_slide(blank)
    add_chrome(
        s3,
        3,
        total_slides,
        "System Architecture",
        "Full-Stack Engineering & Deployment Pipeline",
        "Modular 3-tier REST architecture uniting WebGL 3D visualization with scientific Python computing.",
    )
    tiers = [
        (
            "FRONTEND  (React + Three.js)",
            INK_BLACK,
            [
                ("UI Framework", "React 18, TypeScript, Vite, Tailwind CSS, Framer Motion"),
                ("3D & Charts", "Three.js, React Three Fiber, Drei, Recharts, custom SVG Box/CI plots"),
                ("UX Resilience", "Instanced meshes, debounced API sync, Low-Graphics & 2D Canvas fallback"),
                ("Theme & Demo", "Warm Ivory (#F9F3E6) + Midnight themes & 10-step Professor Demo Mode"),
            ],
        ),
        (
            "BACKEND  (FastAPI + SciPy)",
            BURNT_ORANGE,
            [
                ("API Layer", "FastAPI REST endpoints with strict Pydantic input validation"),
                ("Stat Engine", "NumPy & SciPy for CLO-1/2/3, CLT sampling, OLS & hypothesis tests"),
                ("Simulations", "6 coupled urban models + Bayes Risk Analyzer + Rule-Based Decision Engine"),
                ("PDF Reports", "ReportLab generator with vector charts, formulas, and recommendations"),
            ],
        ),
        (
            "DATA & CLOUD  (SQLite + Vercel)",
            CRIMSON_RED,
            [
                ("Persistence", "SQLite tables for scenarios, runs, datasets, reports & user preferences"),
                ("Synthetic Data", "6 seeded reproducible CSV datasets (seed=42) + custom CSV upload"),
                ("Unit Testing", "37 Pytest unit & API integration tests verifying exact math accuracy"),
                ("Cloud Hosting", "Vercel Services (Vite SPA + FastAPI) synced with GitHub main branch"),
            ],
        ),
    ]
    for i, (head, col, bullets) in enumerate(tiers):
        x = 0.55 + i * 4.18
        add_rect(s3, x, 1.72, 3.88, 4.95, CARD_BG, BORDER_WARM, 1.0)
        add_rect(s3, x, 1.72, 3.88, 0.45, col, rounded=False)
        add_textbox(s3, x + 0.14, 1.80, 3.60, 0.30, head, font_size=11.5, bold=True, color=WHITE)
        add_bullets(s3, x + 0.16, 2.34, 3.56, 4.15, bullets, font_size=11)

    # ================= SLIDE 4: 3D CITY & CITY HEALTH SCORE =================
    s4 = prs.slides.add_slide(blank)
    add_chrome(
        s4,
        4,
        total_slides,
        "3D Digital Twin",
        "Six Interactive Urban Districts & City Health Score",
        "Every slider parameter visually updates district telemetry, overlays, and the weighted City Health composite.",
    )
    add_rect(s4, 0.55, 1.68, 5.75, 5.08, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s4, 0.75, 1.82, 5.3, 0.32, "Six Simulated Districts & Dynamic Indicators", font_size=13.5, bold=True, color=INK_BLACK)
    add_bullets(
        s4,
        0.75,
        2.22,
        5.35,
        4.35,
        [
            ("Downtown Core", "Skyscrapers, Command Spire & landing Burj Khalifa landmark; scales with density & grid load."),
            ("West Residential", "Housing towers whose illuminated windows & water demand respond to population growth."),
            ("East Commercial", "Shopping malls & monorail transit hub driving midday commercial power demand."),
            ("Healthcare District", "General Hospital & trauma clinics monitored for emergency capacity stress."),
            ("Industrial District", "Factories & Power Station Alpha with pulsing load rings and AQI plume feedback."),
            ("Green Zone", "EcoPark & North Water Reservoir featuring a live animated water-level cylinder."),
        ],
        font_size=11,
    )
    add_rect(s4, 6.55, 1.68, 6.22, 3.85, CARD_BG, BORDER_WARM, 1.0)
    s4.shapes.add_picture(str(charts["health"]), Inches(6.70), Inches(1.78), width=Inches(5.92))
    add_rect(s4, 6.55, 5.68, 6.22, 1.08, CREAM_SOFT, BORDER_WARM, 1.0)
    add_textbox(
        s4,
        6.72,
        5.78,
        5.90,
        0.90,
        "Custom Composite Index Formula:\nHealth = 0.22·Traffic + 0.22·Energy + 0.20·Water + 0.18·Environment + 0.18·Infrastructure\n(Configurable weights; educational composite index, not an official municipal rating.)",
        font_size=10,
        color=INK_DARK,
    )

    # ================= SLIDE 5: TRAFFIC & ENERGY MODULES =================
    s5 = prs.slides.add_slide(blank)
    add_chrome(
        s5,
        5,
        total_slides,
        "Modules 1 & 2",
        "Traffic Intelligence & Energy Management",
        "Real-time congestion probability, signal optimization, and peak electricity shortage forecasting.",
    )
    tr = sim["traffic"]
    en = sim["energy"]
    add_rect(s5, 0.55, 1.65, 5.75, 5.15, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s5, 0.72, 1.78, 5.4, 0.30, "Module 1: Traffic & Mobility Intelligence", font_size=13.5, bold=True, color=DEEP_ORANGE)
    add_bullets(
        s5,
        0.72,
        2.15,
        5.4,
        2.55,
        [
            ("Central Tendency & Dispersion", f"Speed Mean = {tr['speed_mean']:.1f}, Median = {tr['speed_median']:.1f}, Mode = {tr['speed_mode']:.0f}, SD = {tr['speed_std']:.2f} km/h"),
            ("Congestion Probability", f"P(Congestion) = {tr['congestion_probability']*100:.1f}%  |  Road Utilization = {tr['road_utilization_pct']:.1f}%"),
            ("Compound Delay", f"P(Congestion U Incident) = {tr['delay_probability']*100:.1f}%  |  Travel Time = {tr['estimated_travel_time_min']:.1f} min"),
            ("OLS Linear Regression", f"Demand = {tr['regression_slope']:.2f}·hour + {tr['regression_intercept']:.1f}  (Pearson r = {tr['correlation_r']:.3f})"),
        ],
        font_size=10.5,
    )
    add_rect(s5, 0.72, 4.78, 5.40, 1.85, CREAM_SOFT, BORDER_WARM, 1.0)
    add_textbox(s5, 0.88, 4.88, 5.1, 0.28, "Before / After Signal Timing Experiment (45s vs 65s)", font_size=11, bold=True, color=INK_BLACK)
    add_textbox(
        s5,
        0.88,
        5.20,
        5.1,
        1.35,
        f"• Current (45s): Congestion = {sig_cmp['current']['congestion_probability']*100:.1f}%, Travel = {sig_cmp['current']['estimated_travel_time_min']:.2f} min\n"
        f"• Alternative (65s): Congestion = {sig_cmp['alternative']['congestion_probability']*100:.1f}%, Travel = {sig_cmp['alternative']['estimated_travel_time_min']:.2f} min\n"
        f"• Delta: {sig_cmp['deltas']['congestion_change_pct_pts']:+.2f} percentage points ({sig_cmp['deltas']['flow_change_vph']:+.0f} veh/h)",
        font_size=10.2,
        color=INK_DARK,
    )

    add_rect(s5, 6.50, 1.65, 6.28, 5.15, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s5, 6.68, 1.78, 5.9, 0.30, "Module 2: Energy Grid & Shortage Probability", font_size=13.5, bold=True, color=CRIMSON_RED)
    s5.shapes.add_picture(str(charts["energy"]), Inches(6.65), Inches(2.12), width=Inches(5.98))
    add_textbox(
        s5,
        6.68,
        5.48,
        5.92,
        1.20,
        f"• Total Mean Demand: {en['total_demand_mw']:.1f} MW  |  Peak Demand: {en['peak_demand_mw']:.1f} MW  (Cap: {base_params.power_capacity_mw:.0f} MW)\n"
        f"• 95% Student's t CI for Mean Demand: [{en['demand_ci_low']:.1f}, {en['demand_ci_high']:.1f}] MW\n"
        f"• Shortage Risk P(Demand > Capacity) = {en['shortage_probability']*100:.1f}%  |  Renewables: {en['renewable_contribution_mw']:.1f} MW",
        font_size=10.2,
        color=INK_DARK,
    )

    # ================= SLIDE 6: POPULATION, ENVIRONMENT & WATER =================
    s6 = prs.slides.add_slide(blank)
    add_chrome(
        s6,
        6,
        total_slides,
        "Modules 3, 4 & 5",
        "Population Forecast, Environment & Water Management",
        "Demographic confidence bands, Normal AQI exceedance risk, and Chebyshev water bounds.",
    )
    pop = sim["population"]
    env = sim["environment"]
    wat = sim["water"]

    add_rect(s6, 0.55, 1.68, 6.18, 5.10, CARD_BG, BORDER_WARM, 1.0)
    s6.shapes.add_picture(str(charts["population"]), Inches(0.68), Inches(1.80), width=Inches(5.92))
    add_textbox(
        s6,
        0.74,
        5.12,
        5.82,
        1.55,
        f"Module 3 — Population Forecast (+{base_params.forecast_years} Years)\n"
        f"• Projected Pop: {pop['projected_population']:,}  (Net growth: +{pop['growth_rate_pct']:.2f}%/yr)\n"
        f"• Housing Demand: {pop['housing_demand_units']:,} units  |  Density: {pop['population_density_per_km2']:,.0f} / km²\n"
        f"• Future Resource Need: {pop['future_energy_mw']:.0f} MW power & {pop['future_water_ml']:.1f} ML/day water",
        font_size=10.5,
        color=INK_DARK,
    )

    add_rect(s6, 6.92, 1.68, 5.86, 2.45, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s6, 7.10, 1.80, 5.5, 0.30, "Module 4: Environmental Monitor (Air Quality)", font_size=13, bold=True, color=EMERALD)
    add_bullets(
        s6,
        7.10,
        2.16,
        5.5,
        1.85,
        [
            ("Normal Distribution", f"Mean AQI = {env['avg_aqi']:.1f}, SD = {env['aqi_std']:.2f} ({env['aqi_category']})"),
            ("Threshold Exceedance", f"P(AQI > 100) = {env['exceed_threshold_prob']*100:.1f}% using Normal survival function"),
            ("Green Space Effect", f"r(Green, AQI) = {env['correlation_green_aqi']:.3f}; Canopy cuts {env['green_space_reduction_aqi']:.1f} AQI pts"),
        ],
        font_size=10.5,
    )

    add_rect(s6, 6.92, 4.30, 5.86, 2.48, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s6, 7.10, 4.42, 5.5, 0.30, "Module 5: Water Supply & Chebyshev Bounds", font_size=13, bold=True, color=DEEP_ORANGE)
    add_bullets(
        s6,
        7.10,
        4.78,
        5.5,
        1.90,
        [
            ("Mass Balance", f"Demand = {wat['total_demand_ml']:.1f} ML/d vs Effective Supply = {wat['effective_supply_ml']:.1f} ML/d"),
            ("Shortage Risk", f"P(Demand > Supply) = {wat['shortage_probability']*100:.1f}%  |  Reservoir = {wat['reservoir_level_pct']:.1f}%"),
            ("Chebyshev's Theorem", f"At least {wat['chebyshev_bound_pct']:.1f}% of days fall within μ ± 2σ regardless of distribution shape"),
        ],
        font_size=10.5,
    )

    # ================= SLIDE 7: CITY RISK ANALYZER =================
    s7 = prs.slides.add_slide(blank)
    add_chrome(
        s7,
        7,
        total_slides,
        "Module 6 — Risk",
        "City Risk Analyzer: Conditional Probability & Bayes' Theorem",
        "Models inter-system dependencies explicitly rather than assuming naive statistical independence.",
    )
    rk = sim["risk"]
    add_rect(s7, 0.55, 1.68, 6.18, 5.10, CARD_BG, BORDER_WARM, 1.0)
    s7.shapes.add_picture(str(charts["risk"]), Inches(0.68), Inches(1.80), width=Inches(5.92))
    add_textbox(
        s7,
        0.74,
        5.25,
        5.82,
        1.35,
        f"Composite Risk Score: {rk['overall_risk_score']:.1f}/100 ({rk['risk_classification']})  |  Top Driver: {rk['most_influential_factor']}\n"
        "Methodology: Conditional & Bayesian propagation adjusts downstream risk probabilities (e.g., Heatwave increases Grid Risk, Traffic increases Pollution Risk, Grid Outages increase Water Pumping Risk).",
        font_size=10.2,
        color=INK_DARK,
    )

    add_rect(s7, 6.92, 1.68, 5.86, 5.10, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s7, 7.10, 1.82, 5.5, 0.30, "Risk Factor Probabilities & Planning Interventions", font_size=13, bold=True, color=CRIMSON_RED)
    factor_items = [(f["name"], f"P = {f['probability']*100:.1f}%  (w={f['weight']:.2f}) — {f['conditional_note']}") for f in rk["factors"][:5]]
    add_bullets(s7, 7.10, 2.20, 5.5, 2.85, factor_items, font_size=10.2)

    add_rect(s7, 7.10, 5.12, 5.50, 1.48, CREAM_SOFT, BORDER_WARM, 1.0)
    add_textbox(s7, 7.24, 5.20, 5.2, 0.25, "Priority Interventions:", font_size=10.5, bold=True, color=INK_BLACK)
    interventions_txt = "\n".join(f"• {iv}" for iv in rk["interventions"][:3])
    add_textbox(s7, 7.24, 5.47, 5.22, 1.08, interventions_txt, font_size=9.8, color=INK_DARK)

    # ================= SLIDE 8: CLO-1 DESCRIPTIVE STATISTICS =================
    s8 = prs.slides.add_slide(blank)
    add_chrome(
        s8,
        8,
        total_slides,
        "Lab — CLO 1",
        "Statistical Laboratory: Descriptive Statistics",
        "Every calculation returns 5 verified steps: Formula, Inputs, Substitution, Result, and Interpretation.",
    )
    add_rect(s8, 0.55, 1.68, 5.95, 5.08, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s8, 0.72, 1.80, 5.6, 0.30, "Live CLO-1 Output (Sample City AQI Telemetry, n = 20)", font_size=13, bold=True, color=DEEP_ORANGE)
    modes_str = ", ".join(str(m) for m in clo1["modes"]) if clo1.get("modes") else "None"
    add_bullets(
        s8,
        0.72,
        2.18,
        5.6,
        3.25,
        [
            ("Central Tendency", f"Mean x̄ = {clo1['mean']:.2f}  |  Median = {clo1['median']:.2f}  |  Mode = {modes_str}"),
            ("Dispersion", f"Range = {clo1['range']:.2f}  |  Sample Var s² = {clo1['sample_variance']:.2f}  |  Sample SD s = {clo1['sample_std']:.2f}"),
            ("Relative Spread", f"Coefficient of Variation (CV) = {clo1['cv_pct']:.2f}%"),
            ("Shape & Outliers", f"Skewness = {clo1['skewness']:.3f} ({clo1['distribution_shape']})  |  IQR = {clo1['iqr']:.2f}"),
            ("Z-Score & Chebyshev", f"Z(84.0) = {clo1['target_z_score']:.2f}  |  k=2 Chebyshev min = {clo1['chebyshev_min_proportion']*100:.1f}% (Actual: {clo1['chebyshev_empirical_proportion']*100:.1f}%)"),
        ],
        font_size=10.8,
    )
    p0 = clo1["proofs"][1]
    add_rect(s8, 0.72, 5.45, 5.60, 1.15, CREAM_SOFT, BORDER_WARM, 1.0)
    add_textbox(
        s8,
        0.85,
        5.53,
        5.34,
        1.02,
        f"5-Part Proof Example ({p0['title']}):\nFormula: {p0['formula']}\nSubstitution: {p0['substitution']}  =>  Result: {p0['result']}",
        font_size=9.5,
        color=INK_DARK,
    )

    add_rect(s8, 6.72, 1.68, 6.06, 5.08, CARD_BG, BORDER_WARM, 1.0)
    s8.shapes.add_picture(str(charts["clo1"]), Inches(6.85), Inches(1.85), width=Inches(5.80))
    add_textbox(
        s8,
        6.88,
        5.30,
        5.75,
        1.25,
        "Lab Features Supported:\n• Built-in dataset column loader, manual numeric entry, or custom CSV upload\n• Interactive Histogram, Five-Number Box Plot SVG, and outlier flagging",
        font_size=10.5,
        color=INK_DARK,
    )

    # ================= SLIDE 9: CLO-2 PROBABILITY & MONTE CARLO =================
    s9 = prs.slides.add_slide(blank)
    add_chrome(
        s9,
        9,
        total_slides,
        "Lab — CLO 2",
        "Probability, Bayes' Theorem & Monte Carlo Verification",
        "Interactive probability trees and 5,000-trial random simulations validating exact theoretical distributions.",
    )
    add_rect(s9, 0.55, 1.68, 5.95, 5.08, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s9, 0.72, 1.80, 5.6, 0.30, "9 Supported Probability & Distribution Modes", font_size=13, bold=True, color=INK_BLACK)
    add_bullets(
        s9,
        0.72,
        2.18,
        5.6,
        2.95,
        [
            ("Counting & Axioms", "Basic Probability, Conditional P(A|B), Independent/Dependent events, nPr & nCr"),
            ("Total Probability & Bayes", f"Interactive Probability Tree: P(A|B) = {clo2_bayes['p_a_given_b']:.4f} vs Monte Carlo empirical verification"),
            ("Discrete & Continuous", "Binomial PMF/CDF, Continuous Uniform [a,b], Normal PDF with interval shading"),
            ("Normal Approx to Binomial", "Automatic np >= 5 & n(1-p) >= 5 check with ±0.5 continuity correction"),
        ],
        font_size=10.8,
    )
    add_rect(s9, 0.72, 5.20, 5.60, 1.38, CREAM_SOFT, BORDER_WARM, 1.0)
    add_textbox(
        s9,
        0.85,
        5.28,
        5.35,
        1.24,
        f"Binomial(n=12, p=0.35) Theoretical vs Simulated (5,000 trials):\n"
        f"• Theoretical Mean μ = {clo2_binom['theoretical_mean']:.2f}, SD σ = {clo2_binom['theoretical_std']:.3f}\n"
        f"• Exact P(X = 5) = {clo2_binom['pmf_at_k']:.4f}  |  Monte Carlo P̂(X = 5) = {clo2_binom['monte_carlo']['empirical_pmf_at_k']:.4f}",
        font_size=10.2,
        color=INK_DARK,
    )

    add_rect(s9, 6.72, 1.68, 6.06, 5.08, CARD_BG, BORDER_WARM, 1.0)
    s9.shapes.add_picture(str(charts["clo2"]), Inches(6.85), Inches(1.85), width=Inches(5.80))
    add_textbox(
        s9,
        6.88,
        5.30,
        5.75,
        1.25,
        "Reproducible NumPy Simulation (seed = 42):\nStudents compare exact analytical probabilities side-by-side with empirical Monte Carlo frequencies to build intuition for the Law of Large Numbers.",
        font_size=10.5,
        color=INK_DARK,
    )

    # ================= SLIDE 10: CLO-3 INFERENCE & CLT SIMULATOR =================
    s10 = prs.slides.add_slide(blank)
    add_chrome(
        s10,
        10,
        total_slides,
        "Lab — CLO 3 & CLT",
        "Statistical Inference & Live Central Limit Theorem Simulator",
        "Hypothesis tests with rejection regions alongside live NumPy sampling convergence.",
    )
    add_rect(s10, 0.55, 1.68, 5.65, 5.08, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s10, 0.72, 1.80, 5.3, 0.30, "CLO-3 Hypothesis Testing & Inference", font_size=13, bold=True, color=CRIMSON_RED)
    add_bullets(
        s10,
        0.72,
        2.16,
        5.3,
        2.95,
        [
            ("6 Statistical Tests", "Z-test, 1/2-Sample t-test, Chi-Square goodness-of-fit, F-test, Pearson r & OLS, CI"),
            ("Live t-Test Example", f"H₀: μ = 68 vs H₁: μ ≠ 68  →  t = {clo3_t['test_statistic']:.3f}, p = {clo3_t['p_value']:.4f}"),
            ("Rigorous Decision", f"Decision: {clo3_t['decision']} at α = 0.05 (never claims 'Accept H₀')"),
            ("CLT Experiment", f"Exponential(λ=0.5): SE drops from {clt_n5['theoretical_se']:.3f} (n=5) to {clt_n30['theoretical_se']:.3f} (n=30)"),
        ],
        font_size=10.5,
    )
    add_rect(s10, 0.72, 5.20, 5.30, 1.38, CREAM_SOFT, BORDER_WARM, 1.0)
    add_textbox(
        s10,
        0.85,
        5.28,
        5.05,
        1.24,
        f"Plain-Language Conclusion:\n{clo3_t['conclusion'][:235]}",
        font_size=9.5,
        color=INK_DARK,
    )

    add_rect(s10, 6.40, 1.68, 6.38, 5.08, CARD_BG, BORDER_WARM, 1.0)
    s10.shapes.add_picture(str(charts["clo3_clt"]), Inches(6.50), Inches(1.88), width=Inches(6.18))
    add_textbox(
        s10,
        6.56,
        5.25,
        6.05,
        1.30,
        "Live CLT Animation Controls:\nSupports Uniform, Exponential, Bimodal, Right-Skewed (Gamma) & Normal populations with Play, Pause, Step (+50 samples), and Reset controls.",
        font_size=10.2,
        color=INK_DARK,
    )

    # ================= SLIDE 11: SCENARIOS, EMERGENCY & REPORTS =================
    s11 = prs.slides.add_slide(blank)
    add_chrome(
        s11,
        11,
        total_slides,
        "Planning Tools",
        "What-If Scenarios, Emergency Center, Decision Engine & PDF Reports",
        "End-to-end decision support backed by SQLite persistence and downloadable ReportLab PDFs.",
    )
    add_rect(s11, 0.55, 1.68, 6.00, 5.08, CARD_BG, BORDER_WARM, 1.0)
    s11.shapes.add_picture(str(charts["scenarios"]), Inches(0.68), Inches(1.82), width=Inches(5.74))
    add_textbox(
        s11,
        0.74,
        5.12,
        5.65,
        1.48,
        f"What-If Scenario Insights (Live Engine):\n"
        f"• Green + Renewables boosts Health from {sim['city_health']['overall_score']:.1f} to {sim_green['city_health']['overall_score']:.1f} and cuts Risk to {sim_green['risk']['overall_risk_score']:.1f}\n"
        f"• High-Growth Stress pushes Risk up to {sim_stress['risk']['overall_risk_score']:.1f}/100",
        font_size=10.2,
        color=INK_DARK,
    )

    add_rect(s11, 6.75, 1.68, 6.03, 5.08, CARD_BG, BORDER_WARM, 1.0)
    add_textbox(s11, 6.92, 1.82, 5.7, 0.30, "Decision Support & Academic Deliverables", font_size=13, bold=True, color=DEEP_ORANGE)
    add_bullets(
        s11,
        6.92,
        2.22,
        5.7,
        4.35,
        [
            ("Scenario Manager", "Save, rename, load, delete & compare Baseline vs A/B/C with uncertainty margins."),
            ("Emergency Center", "7 educational stress events (Heatwave, Rainfall, Outage, Drought, Influx, etc.) with timeline playback."),
            ("Statistical Decision Engine", "Rule-based insights linking computed p-values, CIs, and thresholds to actions (no fake AI)."),
            ("Dataset Manager", "6 synthetic CSVs (seed=42), missing-value detection, preview & user CSV uploads."),
            ("PDF Report Generator", "Exports multi-page ReportLab PDF with parameters, formulas, vector charts & recommendations."),
        ],
        font_size=10.8,
    )

    # ================= SLIDE 12: VERIFICATION & LIVE LINKS =================
    s12 = prs.slides.add_slide(blank)
    set_bg(s12, INK_BLACK)
    add_rect(s12, 0, 0, 5.2, 0.12, BURNT_ORANGE, rounded=False)
    add_rect(s12, 5.2, 0, 4.4, 0.12, CRIMSON_RED, rounded=False)
    add_rect(s12, 9.6, 0, 3.733, 0.12, IVORY_BG, rounded=False)

    add_textbox(s12, 0.70, 0.65, 11.9, 0.40, "VERIFICATION  •  LIVE DEPLOYMENT  •  DEMO READY", font_size=11, bold=True, color=BURNT_ORANGE)
    add_textbox(s12, 0.70, 1.15, 11.9, 0.75, "CityVerse Is Live, Tested & Ready to Present", font_size=34, bold=True, color=WHITE)

    summary_cards = [
        ("37 / 37 Passed", "Pytest unit & API tests verifying CLO-1/2/3, CLT, scenarios, datasets & PDF reports", BURNT_ORANGE),
        ("0 Build Errors", "TypeScript strict check & Vite production bundle verified (code-split 3D & charts)", EMERALD),
        ("10-Step Demo Mode", "Built-in guided Professor Demo Mode walking through every statistical concept live", CRIMSON_RED),
    ]
    for i, (t, d, col) in enumerate(summary_cards):
        cx = 0.70 + i * 4.05
        add_rect(s12, cx, 2.25, 3.82, 2.05, RGBColor(0x27, 0x27, 0x2A), col, 1.4)
        add_textbox(s12, cx + 0.20, 2.45, 3.42, 0.45, t, font_size=22, bold=True, color=col)
        add_textbox(s12, cx + 0.20, 3.00, 3.42, 1.10, d, font_size=11.5, color=RGBColor(0xE4, 0xE4, 0xE7))

    add_rect(s12, 0.70, 4.65, 11.93, 1.95, IVORY_BG, BURNT_ORANGE, 1.6)
    add_textbox(s12, 0.95, 4.82, 11.4, 0.35, "Access CityVerse Online & Source Code", font_size=15, bold=True, color=INK_BLACK)
    add_textbox(
        s12,
        0.95,
        5.25,
        11.4,
        1.15,
        "• Live Production App (Vercel):   https://city-verse-eight.vercel.app\n"
        "• GitHub Source Repository:     https://github.com/Ahmad-Haassan/city-verse\n"
        "• Local Startup (Windows):      start.bat  or  .\\start.ps1  (http://localhost:5173)",
        font_size=13,
        bold=True,
        color=DEEP_ORANGE,
    )

    add_textbox(
        s12,
        0.70,
        6.92,
        11.9,
        0.32,
        "Thank You — Questions & Live Command Center Demonstration",
        font_size=12,
        color=RGBColor(0xA1, 0xA1, 0xAA),
        align=PP_ALIGN.CENTER,
    )

    out_root = ROOT / "CityVerse_Presentation.pptx"
    prs.save(str(out_root))
    print("Saved PowerPoint:", out_root, "size:", out_root.stat().st_size, "slides:", len(prs.slides))


if __name__ == "__main__":
    main()
