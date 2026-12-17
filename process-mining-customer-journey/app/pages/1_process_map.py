
"""
Process Map - DFG từ toàn bộ event log.
Đọc kết quả đã được backend tính toán.
"""

import sys
from pathlib import Path

import streamlit as st
import pandas as pd
import graphviz

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from utils import PROCESSED_DIR

st.set_page_config(page_title="Process Map (DFG)", layout="wide")
st.title("🗺️ Sơ đồ quy trình (Directly-Follows Graph)")

@st.cache_data
def load_dfg():
    path = PROCESSED_DIR / "discovery" / "dfg_edges.csv"
    return pd.read_csv(path)

try:
    edges = load_dfg()
except Exception as exc:
    st.error(f"Không đọc được kết quả DFG: {exc}")
    st.stop()

required = {
    "source", "target", "frequency", "avg_gap_seconds"
}
missing = required - set(edges.columns)

if missing:
    st.error(f"DFG thiếu các cột: {sorted(missing)}")
    st.stop()

st.caption(
    "Nguồn: DFG tổng hợp từ toàn bộ event log "
    "(20.688.242 sự kiện)."
)

c1, c2, c3 = st.columns(3)
c1.metric("Số hoạt động", len(
    set(edges["source"]) | set(edges["target"])
))
c2.metric("Loại chuyển tiếp", len(edges))
c3.metric(
    "Tổng lượt chuyển tiếp",
    f"{int(edges['frequency'].sum()):,}"
)

metric_type = st.radio(
    "Chỉ số hiển thị trên cạnh",
    ["Tần suất (Số lượt)", "Thời gian chờ TB (giờ)"],
    horizontal=True
)

max_freq = int(edges["frequency"].max())

min_filter = st.slider(
    "Lọc cạnh có tần suất tối thiểu",
    min_value=1,
    max_value=max_freq,
    value=1
)

flows = edges.loc[
    edges["frequency"] >= min_filter
].copy()

dot = graphviz.Digraph(format="svg")
dot.attr(rankdir="LR", bgcolor="transparent")
dot.attr("node", fontname="Arial")
dot.attr("edge", fontname="Arial")

activities = sorted(
    set(edges["source"]) | set(edges["target"])
)

for activity in activities:
    dot.node(
        str(activity),
        str(activity),
        shape="box",
        style="rounded,filled",
        fillcolor="#E1F5FE",
        color="#0288D1",
        fontsize="12"
    )

for _, row in flows.iterrows():
    if metric_type == "Tần suất (Số lượt)":
        label = f"{int(row['frequency']):,} lượt"
    else:
        hours = row["avg_gap_seconds"] / 3600
        label = f"{hours:,.2f} giờ"

    dot.edge(
        str(row["source"]),
        str(row["target"]),
        label=label,
        color="#546E7A",
        fontsize="9"
    )

st.subheader("Sơ đồ Directly-Follows Graph")
st.graphviz_chart(dot, use_container_width=True)

st.subheader("Chi tiết các chuyển tiếp")

display = edges.copy()
display["avg_gap_hours"] = (
    display["avg_gap_seconds"] / 3600
)

st.dataframe(
    display.sort_values(
        "frequency", ascending=False
    ),
    use_container_width=True,
    hide_index=True
)

st.info(
    "Mỗi cạnh biểu diễn hai sự kiện liên tiếp trong "
    "cùng phiên. Thời gian trung bình có thể bị ảnh "
    "hưởng bởi các phiên kéo dài bất thường."
)
