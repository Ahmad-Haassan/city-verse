from __future__ import annotations

import os
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.charts.linecharts import HorizontalLineChart
from reportlab.graphics.shapes import Drawing, String
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.database import db
from app.models.schemas import ReportGenerateRequest


def get_reports_dir() -> Path:
    env_dir = os.getenv("CITYVERSE_REPORTS_DIR")
    if env_dir:
        path = Path(env_dir)
    elif os.getenv("VERCEL"):
        path = Path("/tmp/cityverse/reports")
    else:
        path = Path(__file__).resolve().parents[3] / "reports"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _build_subsystem_bar_chart(sim: Dict[str, Any]) -> Drawing:
    drawing = Drawing(460, 185)
    drawing.add(
        String(
            10,
            170,
            "City Health Subsystem Scores (0-100) vs Composite Health & Risk",
            fontName="Helvetica-Bold",
            fontSize=10,
            fillColor=colors.HexColor("#0F172A"),
        )
    )
    comps = sim["city_health"]["components"]
    values = [
        round(float(comps["traffic"]), 1),
        round(float(comps["energy"]), 1),
        round(float(comps["water"]), 1),
        round(float(comps["environment"]), 1),
        round(float(comps["infrastructure"]), 1),
        round(float(sim["city_health"]["overall_score"]), 1),
        round(float(sim["risk"]["overall_risk_score"]), 1),
    ]
    chart = VerticalBarChart()
    chart.x = 40
    chart.y = 30
    chart.height = 125
    chart.width = 400
    chart.data = [values]
    chart.categoryAxis.categoryNames = [
        "Traffic",
        "Energy",
        "Water",
        "Env",
        "Infra",
        "Health",
        "Risk",
    ]
    chart.categoryAxis.labels.fontSize = 8
    chart.valueAxis.valueMin = 0
    chart.valueAxis.valueMax = 100
    chart.valueAxis.valueStep = 20
    chart.valueAxis.labels.fontSize = 8
    chart.bars[0].fillColor = colors.HexColor("#0284C7")
    drawing.add(chart)
    return drawing


def _build_energy_line_chart(sim: Dict[str, Any]) -> Drawing:
    drawing = Drawing(460, 185)
    drawing.add(
        String(
            10,
            170,
            "24-Hour Grid Load Profile (Demand MW vs Effective Capacity MW)",
            fontName="Helvetica-Bold",
            fontSize=10,
            fillColor=colors.HexColor("#0F172A"),
        )
    )
    curve = sim["energy"]["hourly_curve"]
    demands = [float(pt["demand"]) for pt in curve]
    capacities = [float(pt["capacity"]) for pt in curve]
    max_y = max(max(demands), max(capacities), 100.0) * 1.15

    chart = HorizontalLineChart()
    chart.x = 45
    chart.y = 30
    chart.height = 125
    chart.width = 395
    chart.data = [demands, capacities]
    chart.categoryAxis.categoryNames = [pt["hour"] if idx % 3 == 0 else "" for idx, pt in enumerate(curve)]
    chart.categoryAxis.labels.fontSize = 7
    chart.valueAxis.valueMin = 0
    chart.valueAxis.valueMax = round(max_y, 0)
    chart.valueAxis.labels.fontSize = 8
    chart.lines[0].strokeColor = colors.HexColor("#0284C7")
    chart.lines[0].strokeWidth = 2.0
    chart.lines[1].strokeColor = colors.HexColor("#DC2626")
    chart.lines[1].strokeWidth = 1.5
    drawing.add(chart)
    return drawing


def generate_pdf_report(
    req: ReportGenerateRequest,
    sim: Dict[str, Any],
    dataset_meta: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    report_id = f"rep-{uuid.uuid4().hex[:10]}"
    created_at = datetime.now(timezone.utc).isoformat()
    safe_slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", req.title).strip("_")[:32] or "cityverse_report"
    file_name = f"{safe_slug}_{report_id}.pdf"
    file_path = get_reports_dir() / file_name

    dataset_name = dataset_meta["name"] if dataset_meta else "Live Digital Twin Simulation (Synthetic)"
    dataset_desc = (
        f"{dataset_meta['name']} ({dataset_meta['row_count']} rows, "
        f"{'Synthetic seed=' + str(dataset_meta.get('seed')) if dataset_meta.get('is_synthetic') else 'Uploaded CSV'})"
        if dataset_meta
        else "Generated from live CityVerse parametric digital-twin equations (synthetic telemetry)."
    )

    doc = SimpleDocTemplate(
        str(file_path),
        pagesize=letter,
        rightMargin=0.65 * inch,
        leftMargin=0.65 * inch,
        topMargin=0.65 * inch,
        bottomMargin=0.65 * inch,
        title=req.title,
        author="CityVerse Statistical Digital Twin",
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "CVTitle",
        parent=styles["Title"],
        fontSize=19,
        textColor=colors.HexColor("#0F172A"),
        spaceAfter=6,
    )
    subtitle_style = ParagraphStyle(
        "CVSub",
        parent=styles["Normal"],
        fontSize=9.5,
        textColor=colors.HexColor("#475569"),
        spaceAfter=12,
    )
    h2_style = ParagraphStyle(
        "CVH2",
        parent=styles["Heading2"],
        fontSize=12.5,
        textColor=colors.HexColor("#0369A1"),
        spaceBefore=12,
        spaceAfter=6,
    )
    body_style = ParagraphStyle(
        "CVBody",
        parent=styles["Normal"],
        fontSize=9.5,
        leading=13.5,
        textColor=colors.HexColor("#1E293B"),
        spaceAfter=6,
    )
    mono_style = ParagraphStyle(
        "CVMono",
        parent=styles["Normal"],
        fontName="Courier",
        fontSize=8.2,
        leading=11,
        textColor=colors.HexColor("#0F172A"),
        backColor=colors.HexColor("#F1F5F9"),
        spaceAfter=4,
    )

    story: List[Any] = []

    # Header & Branding
    story.append(Paragraph("CITYVERSE | STATISTICAL URBAN DIGITAL TWIN", subtitle_style))
    story.append(Paragraph(req.title, title_style))
    story.append(
        Paragraph(
            f"Generated: {created_at[:19].replace('T', ' ')} UTC &nbsp;|&nbsp; Run ID: {sim['run_id']} "
            f"&nbsp;|&nbsp; Dataset: {dataset_name}",
            subtitle_style,
        )
    )

    # 1. Research Objective & Problem Statement
    story.append(Paragraph("1. Research Objective & Problem Statement", h2_style))
    story.append(Paragraph(f"<b>Research Objective:</b> {req.research_objective}", body_style))
    story.append(Paragraph(f"<b>Problem Statement:</b> {req.problem_statement}", body_style))
    story.append(Paragraph(f"<b>Data Source:</b> {dataset_desc}", body_style))

    # 2. Simulation Input Parameters
    story.append(Paragraph("2. Simulation Input Parameters", h2_style))
    p = sim["parameters"]
    param_rows = [
        ["Subsystem", "Parameter", "Value", "Subsystem", "Parameter", "Value"],
        ["Traffic", "Vehicle Count", f"{p['vehicle_count']:,}", "Population", "Population", f"{p['population']:,}"],
        ["Traffic", "Road Capacity", f"{p['road_capacity']:,}", "Population", "Growth Horizon", f"{p['forecast_years']} yrs"],
        ["Traffic", "Signal Duration", f"{p['signal_duration_sec']} s", "Environment", "Green Space", f"{p['green_space_pct']}%"],
        ["Energy", "Power Capacity", f"{p['power_capacity_mw']} MW", "Environment", "Wind Speed", f"{p['wind_speed_kmh']} km/h"],
        ["Energy", "Temperature", f"{p['temperature_c']} °C", "Water", "Supply / Day", f"{p['water_supply_ml_day']} ML"],
        ["Energy", "Renewables", f"{p['renewable_pct']}%", "Emergency", "Active Event", f"{p['emergency_event']} ({p['emergency_severity']:.2f})"],
    ]
    param_table = Table(param_rows, colWidths=[0.8 * inch, 1.3 * inch, 1.0 * inch, 0.85 * inch, 1.25 * inch, 1.3 * inch])
    param_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(param_table)

    # 3. Core Simulation KPIs & Charts
    story.append(Paragraph("3. Quantitative Simulation Outputs & Vector Visuals", h2_style))
    kpi_rows = [
        ["Metric", "Computed Value", "Statistical / Engineering Context"],
        [
            "City Health Score",
            f"{sim['city_health']['overall_score']:.1f} / 100",
            f"Baseline delta: {sim['city_health']['baseline_delta']:+.1f} pts",
        ],
        [
            "Overall Risk Index",
            f"{sim['risk']['overall_risk_score']:.1f} / 100 ({sim['risk']['risk_classification']})",
            f"Top driver: {sim['risk']['most_influential_factor']}",
        ],
        [
            "Traffic Congestion Prob.",
            f"{sim['traffic']['congestion_probability'] * 100:.1f}%",
            f"Travel time: {sim['traffic']['estimated_travel_time_min']:.1f} min | Flow: {sim['traffic']['traffic_flow_rate_vph']:.0f} vph",
        ],
        [
            "Energy Grid Demand",
            f"{sim['energy']['total_demand_mw']:.1f} MW",
            f"95% CI [{sim['energy']['demand_ci_low']:.1f}, {sim['energy']['demand_ci_high']:.1f}] MW | P(Shortage) = {sim['energy']['shortage_probability']*100:.1f}%",
        ],
        [
            "Air Quality (AQI)",
            f"{sim['environment']['avg_aqi']:.1f} ({sim['environment']['aqi_category']})",
            f"P(AQI > 100) = {sim['environment']['exceed_threshold_prob']*100:.1f}% | Green-AQI r = {sim['environment']['correlation_green_aqi']:.3f}",
        ],
        [
            "Water Balance",
            f"{sim['water']['total_demand_ml']:.1f} vs {sim['water']['effective_supply_ml']:.1f} ML/day",
            f"P(Shortage) = {sim['water']['shortage_probability']*100:.1f}% | Reserve buffer: {sim['water']['reservoir_depletion_days']:.0f} days",
        ],
        [
            "Population Forecast",
            f"{sim['population']['projected_population']:,}",
            f"Growth {sim['population']['growth_rate_pct']:.2f}%/yr | Housing deficit: {sim['population']['housing_deficit']:,} units",
        ],
    ]
    kpi_table = Table(kpi_rows, colWidths=[1.65 * inch, 1.85 * inch, 3.6 * inch])
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0369A1")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    story.append(kpi_table)
    story.append(Spacer(1, 10))
    story.append(_build_subsystem_bar_chart(sim))
    story.append(Spacer(1, 8))
    story.append(_build_energy_line_chart(sim))

    # 4. Mathematical Formulas, Substitutions & Proofs
    story.append(Paragraph("4. Mathematical Formulas, Substitutions & Proofs", h2_style))
    proof_selection = [
        sim["traffic"]["proofs"][0],
        sim["energy"]["proofs"][1],
        sim["energy"]["proofs"][2],
        sim["population"]["proofs"][1],
        sim["environment"]["proofs"][1],
        sim["water"]["proofs"][3],
        sim["risk"]["proofs"][0],
        sim["risk"]["proofs"][2],
    ]
    for pf in proof_selection:
        story.append(Paragraph(f"<b>{pf['title']}</b> -> <b>{pf['result']}</b>", body_style))
        story.append(Paragraph(f"Formula: {pf['formula']}<br/>Substitution: {pf['substitution']}", mono_style))
        story.append(Paragraph(pf["interpretation"], body_style))

    # Optional CLO lab summary if supplied
    if req.selected_clo_summary:
        story.append(Paragraph("5. Statistical Lab Summary Snapshot", h2_style))
        for k, v in list(req.selected_clo_summary.items())[:8]:
            story.append(Paragraph(f"<b>{k}:</b> {v}", body_style))

    # 6. Statistical Interpretation, Limitations & Recommendations
    story.append(Paragraph("6. Statistical Interpretation, Limitations & Recommendations", h2_style))
    if sim.get("emergency_impact_summary"):
        story.append(Paragraph(f"<b>Emergency Stress Active:</b> {sim['emergency_impact_summary']}", body_style))
    for dec in sim["decisions"]:
        story.append(
            Paragraph(
                f"<b>[{dec['severity'].upper()} | {dec['module']}] {dec['title']}:</b> "
                f"{dec['evidence']} <i>Action:</i> {dec['recommended_action']}",
                body_style,
            )
        )
    story.append(Spacer(1, 6))
    story.append(
        Paragraph(
            f"<b>Limitations & Methodological Transparency:</b> {sim['is_synthetic_disclaimer']} "
            f"{sim['city_health']['disclaimer']} {sim['risk']['methodology_note']}",
            body_style,
        )
    )
    story.append(
        Paragraph(
            f"<b>Conclusion:</b> Under the evaluated parameters, CityVerse records a composite health index of "
            f"{sim['city_health']['overall_score']:.1f}/100 and a {sim['risk']['risk_classification']} cascading risk "
            f"profile ({sim['risk']['overall_risk_score']:.1f}/100). Prioritizing {sim['risk']['most_influential_factor']} "
            "provides the highest marginal reduction in multi-system failure probability.",
            body_style,
        )
    )

    doc.build(story)

    return db.save_report(
        report_id=report_id,
        title=req.title,
        created_at=created_at,
        dataset_name=dataset_name,
        city_health_score=float(sim["city_health"]["overall_score"]),
        overall_risk_score=float(sim["risk"]["overall_risk_score"]),
        file_name=file_name,
        file_path=str(file_path),
    )
