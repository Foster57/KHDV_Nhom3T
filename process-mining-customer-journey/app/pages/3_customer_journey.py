
"""
Customer Journey Dashboard
- Funnel: toàn bộ dữ liệu, đúng thứ tự View -> Cart -> Purchase
- Sankey: dữ liệu DFG tổng hợp từ backend
- Trace variants: dữ liệu mẫu
"""

import sys
from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
import streamlit as st

APP_DIR = Path(__file__).resolve().parent.parent
if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from utils import PROCESSED_DIR, get_data

st.set_page_config(
    page_title="Customer Journey",
    page_icon="🛤️",
    layout="wide"
)

st.title("🛤️ Hành trình khách hàng")
st.caption(
    "Phân tích hành trình từ xem sản phẩm đến mua hàng "
    "dựa trên dữ liệu thương mại điện tử."
)


# ============================================================
# LOAD BACKEND RESULTS
# ============================================================

@st.cache_data
def load_funnel():
    return pd.read_csv(
        PROCESSED_DIR / "journey" / "funnel_stages.csv"
    )


@st.cache_data
def load_dfg():
    return pd.read_csv(
        PROCESSED_DIR / "discovery" / "dfg_edges.csv"
    )


try:
    funnel = load_funnel()
    dfg = load_dfg()
except Exception as exc:
    st.error(f"Không thể đọc dữ liệu backend: {exc}")
    st.stop()


required_funnel = {
    "stage",
    "sessions",
    "percentage_of_all_sessions",
    "conversion_from_previous_pct"
}

required_dfg = {
    "source",
    "target",
    "frequency"
}

if not required_funnel.issubset(funnel.columns):
    st.error(
        "funnel_stages.csv thiếu cột: "
        f"{sorted(required_funnel - set(funnel.columns))}"
    )
    st.stop()

if not required_dfg.issubset(dfg.columns):
    st.error(
        "dfg_edges.csv thiếu cột: "
        f"{sorted(required_dfg - set(dfg.columns))}"
    )
    st.stop()


# ============================================================
# FUNNEL METRICS
# ============================================================

stage_names = {
    "View": "Xem sản phẩm",
    "Cart after View": "Thêm vào giỏ",
    "Purchase after Cart": "Mua hàng"
}

funnel = funnel.copy()
funnel["stage_vi"] = funnel["stage"].replace(stage_names)

# Đảm bảo thứ tự cố định
stage_order = [
    "View",
    "Cart after View",
    "Purchase after Cart"
]

funnel["stage"] = pd.Categorical(
    funnel["stage"],
    categories=stage_order,
    ordered=True
)

funnel = funnel.sort_values("stage").reset_index(drop=True)

counts = funnel.set_index("stage")["sessions"]

view_count = int(counts.loc["View"])
cart_count = int(counts.loc["Cart after View"])
purchase_count = int(counts.loc["Purchase after Cart"])

view_cart_rate = (
    cart_count / view_count * 100
    if view_count else 0
)

cart_purchase_rate = (
    purchase_count / cart_count * 100
    if cart_count else 0
)

overall_rate = (
    purchase_count / view_count * 100
    if view_count else 0
)


# ============================================================
# OVERVIEW
# ============================================================

st.subheader("📊 Tổng quan phễu chuyển đổi")

c1, c2, c3, c4 = st.columns(4)

c1.metric("Phiên có View", f"{view_count:,}")
c2.metric("View → Cart", f"{view_cart_rate:.2f}%")
c3.metric("Cart → Purchase", f"{cart_purchase_rate:.2f}%")
c4.metric("View → Purchase", f"{overall_rate:.2f}%")

st.caption(
    "Các tỷ lệ trên dựa trên phễu có thứ tự, "
    "không phải tỷ lệ mua hàng của tất cả phiên."
)


# ============================================================
# CHART SELECTOR
# ============================================================

st.divider()

chart_type = st.radio(
    "Chọn loại biểu đồ:",
    [
        "Funnel (Phễu chuyển đổi)",
        "Sankey (Luồng chuyển tiếp)"
    ],
    horizontal=True
)


# ============================================================
# FUNNEL CHART
# ============================================================

if chart_type == "Funnel (Phễu chuyển đổi)":

    st.subheader("Phễu chuyển đổi hành trình")

    fig = go.Figure(
        go.Funnel(
            y=funnel["stage_vi"],
            x=funnel["sessions"],
            textinfo="value+percent initial",
            textposition="inside",
            marker=dict(
                color=["#0288D1", "#26A69A", "#FFB74D"]
            ),
            connector=dict(
                line=dict(color="gray", width=1)
            )
        )
    )

    fig.update_layout(
        height=450,
        margin=dict(l=30, r=30, t=30, b=30),
        font=dict(size=13)
    )

    st.plotly_chart(fig, use_container_width=True)

    st.subheader("Chi tiết chuyển đổi")

    display = funnel[
        [
            "stage_vi",
            "sessions",
            "percentage_of_all_sessions",
            "conversion_from_previous_pct"
        ]
    ].copy()

    display.columns = [
        "Giai đoạn",
        "Số phiên",
        "% tổng số phiên",
        "% chuyển đổi từ bước trước"
    ]

    st.dataframe(
        display,
        use_container_width=True,
        hide_index=True,
        column_config={
            "Số phiên": st.column_config.NumberColumn(
                format="%d"
            ),
            "% tổng số phiên": st.column_config.NumberColumn(
                format="%.2f%%"
            ),
            "% chuyển đổi từ bước trước":
                st.column_config.NumberColumn(
                    format="%.2f%%"
                )
        }
    )

    # Drop-off
    drop_view_cart = 100 - view_cart_rate
    drop_cart_purchase = 100 - cart_purchase_rate

    st.subheader("📉 Tỷ lệ rơi rụng")

    col1, col2 = st.columns(2)

    with col1:
        st.metric(
            "Rơi rụng View → Cart",
            f"{drop_view_cart:.2f}%"
        )

    with col2:
        st.metric(
            "Rơi rụng Cart → Purchase",
            f"{drop_cart_purchase:.2f}%"
        )

    st.info(
        f"Trong {view_count:,} phiên đạt bước View, "
        f"có {cart_count:,} phiên tiếp tục đến Cart "
        f"và {purchase_count:,} phiên hoàn tất Purchase "
        "theo đúng thứ tự."
    )

    st.caption(
        "Rơi rụng ở đây nghĩa là phiên không đạt bước "
        "kế tiếp trong phễu có thứ tự; không đồng nghĩa "
        "với việc khách hàng đã rời website vĩnh viễn."
    )


# ============================================================
# SANKEY
# ============================================================

else:

    st.subheader("Biểu đồ luồng Sankey")

    # Bỏ self-loops vì Sankey không biểu diễn tốt
    flows = dfg[
        dfg["source"] != dfg["target"]
    ].copy()

    max_frequency = int(flows["frequency"].max())

    min_frequency = st.slider(
        "Số lượt tối thiểu",
        min_value=1,
        max_value=max_frequency,
        value=1
    )

    flows = flows[
        flows["frequency"] >= min_frequency
    ]

    if flows.empty:
        st.info("Không có luồng nào đạt ngưỡng lọc.")

    else:
        # DFG có chu trình hai chiều; để Sankey dễ đọc,
        # chỉ giữ các luồng tiến theo hành trình tham chiếu.
        stage_rank = {
            "view": 0,
            "cart": 1,
            "remove_from_cart": 2,
            "purchase": 3
        }

        flows["source_rank"] = flows["source"].map(stage_rank)
        flows["target_rank"] = flows["target"].map(stage_rank)

        flows = flows[
            flows["source_rank"] < flows["target_rank"]
        ]

        if flows.empty:
            st.info("Không có luồng tiến phù hợp với bộ lọc.")

        else:
            labels = [
                "view",
                "cart",
                "remove_from_cart",
                "purchase"
            ]

            idx = {name: i for i, name in enumerate(labels)}

            fig = go.Figure(
                go.Sankey(
                    node=dict(
                        label=labels,
                        pad=25,
                        thickness=22
                    ),
                    link=dict(
                        source=flows["source"].map(idx),
                        target=flows["target"].map(idx),
                        value=flows["frequency"]
                    )
                )
            )

            fig.update_layout(
                height=500,
                font_size=13,
                margin=dict(l=20, r=20, t=30, b=20)
            )

            st.plotly_chart(fig, use_container_width=True)

            st.caption(
                "Sankey chỉ minh họa một phần các chuyển tiếp "
                "tiến theo thứ tự tham chiếu. Các vòng lặp "
                "và chuyển tiếp ngược được loại khỏi biểu đồ. "
                "Xem Process Map để biết DFG đầy đủ."
            )


# ============================================================
# TRACE VARIANTS - SAMPLE
# ============================================================

st.divider()

st.subheader("Trace Variants (Các biến thể hành trình)")

st.caption(
    "Phân tích các chuỗi hoạt động trên dữ liệu mẫu. "
    "Không sử dụng tỷ lệ này để suy rộng cho toàn bộ dataset."
)

try:
    sample_df = get_data()

    if sample_df.empty:
        st.info("Chưa có dữ liệu mẫu.")

    else:
        variants = (
            sample_df.groupby("case_id")["activity"]
            .apply(lambda s: " → ".join(s))
            .value_counts()
            .reset_index()
        )

        variants.columns = ["Biến thể", "Số case"]

        variants["Tỷ lệ %"] = (
            variants["Số case"]
            / variants["Số case"].sum()
            * 100
        ).round(2)

        st.caption(
            f"Có {len(variants):,} biến thể trong dữ liệu mẫu. "
            "Hiển thị 20 biến thể phổ biến nhất."
        )

        st.dataframe(
            variants.head(20),
            use_container_width=True,
            hide_index=True
        )

except Exception as exc:
    st.warning(f"Không thể phân tích dữ liệu mẫu: {exc}")
