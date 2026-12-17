
"""
Bottleneck Analysis
Phân tích thời gian chuyển đổi hành trình khách hàng.

Nguồn dữ liệu:
data/processed/performance/performance_within_24h.csv
"""

import sys
from pathlib import Path

import pandas as pd
import plotly.express as px
import streamlit as st

# ============================================================
# 1. CONFIGURATION
# ============================================================

APP_DIR = Path(__file__).resolve().parent.parent

if str(APP_DIR) not in sys.path:
    sys.path.insert(0, str(APP_DIR))

from utils import PROCESSED_DIR

st.set_page_config(
    page_title="Bottleneck Analysis",
    page_icon="⏱️",
    layout="wide"
)

st.title("⏱️ Phân tích điểm nghẽn thời gian")

st.caption(
    "Phân tích thời gian chuyển đổi giữa các giai đoạn "
    "trong hành trình khách hàng, dựa trên dữ liệu toàn bộ hệ thống."
)

# ============================================================
# 2. LOAD DATA
# ============================================================

@st.cache_data
def load_performance():
    path = (
        PROCESSED_DIR
        / "performance"
        / "performance_within_24h.csv"
    )

    return pd.read_csv(path)


try:
    df = load_performance()

except Exception as e:
    st.error(f"Không thể tải dữ liệu: {e}")
    st.stop()


REQUIRED_COLUMNS = [
    "transition",
    "sessions_within_24h",
    "avg_seconds_within_24h",
    "median_seconds_within_24h",
    "p90_seconds_within_24h"
]

missing = [
    col for col in REQUIRED_COLUMNS
    if col not in df.columns
]

if missing:
    st.error(f"Dataset thiếu các cột: {missing}")
    st.stop()

if df.empty:
    st.warning("Không có dữ liệu phân tích.")
    st.stop()

# ============================================================
# 3. PREPROCESSING
# ============================================================

df = df.copy()

df["avg_minutes"] = (
    df["avg_seconds_within_24h"] / 60
)

df["median_minutes"] = (
    df["median_seconds_within_24h"] / 60
)

df["p90_minutes"] = (
    df["p90_seconds_within_24h"] / 60
)

df["transition_vi"] = df["transition"].replace({
    "View to Cart": "Xem → Giỏ hàng",
    "Cart to Purchase": "Giỏ hàng → Mua hàng"
})

# ============================================================
# 4. KPI
# ============================================================

st.subheader("📊 Tổng quan hiệu suất chuyển đổi")

view_cart = df[
    df["transition"] == "View to Cart"
]

cart_purchase = df[
    df["transition"] == "Cart to Purchase"
]

col1, col2, col3 = st.columns(3)

with col1:
    if not view_cart.empty:
        value = view_cart.iloc[0]["median_minutes"]

        st.metric(
            "Trung vị Xem → Giỏ hàng",
            f"{value:.2f} phút"
        )

with col2:
    if not cart_purchase.empty:
        value = cart_purchase.iloc[0]["median_minutes"]

        st.metric(
            "Trung vị Giỏ hàng → Mua hàng",
            f"{value:.2f} phút"
        )

with col3:
    total_sessions = int(
        df["sessions_within_24h"].sum()
    )

    st.metric(
        "Tổng lượt chuyển đổi được đo",
        f"{total_sessions:,}"
    )

st.caption(
    "Chỉ tính các khoảng chuyển đổi không quá 24 giờ. "
    "Một phiên có thể đóng góp vào cả hai giai đoạn."
)

# ============================================================
# 5. MEDIAN BAR CHART
# ============================================================

st.divider()

st.subheader("📈 Trung vị thời gian chuyển đổi")

fig_median = px.bar(
    df,
    x="transition_vi",
    y="median_minutes",
    text="median_minutes",
    labels={
        "transition_vi": "Giai đoạn chuyển đổi",
        "median_minutes": "Thời gian (phút)"
    }
)

fig_median.update_traces(
    texttemplate="%{text:.2f} phút",
    textposition="outside"
)

fig_median.update_layout(
    height=420,
    showlegend=False,
    margin=dict(t=35, b=30)
)

st.plotly_chart(
    fig_median,
    use_container_width=True
)

# ============================================================
# 6. MEAN - MEDIAN - P90 COMPARISON
# ============================================================

st.subheader("📊 So sánh trung bình, trung vị và P90")

comparison = df[
    [
        "transition_vi",
        "avg_minutes",
        "median_minutes",
        "p90_minutes"
    ]
].melt(
    id_vars="transition_vi",
    var_name="statistic",
    value_name="minutes"
)

comparison["statistic"] = comparison["statistic"].replace({
    "avg_minutes": "Trung bình",
    "median_minutes": "Trung vị",
    "p90_minutes": "P90"
})

fig_comparison = px.bar(
    comparison,
    x="transition_vi",
    y="minutes",
    color="statistic",
    barmode="group",
    labels={
        "transition_vi": "Giai đoạn",
        "minutes": "Thời gian (phút)",
        "statistic": "Chỉ số"
    }
)

fig_comparison.update_layout(
    height=450,
    margin=dict(t=30, b=30)
)

st.plotly_chart(
    fig_comparison,
    use_container_width=True
)

# ============================================================
# 7. DETAIL TABLE
# ============================================================

st.divider()

st.subheader("📋 Bảng thống kê chi tiết")

display_df = df[
    [
        "transition_vi",
        "sessions_within_24h",
        "avg_minutes",
        "median_minutes",
        "p90_minutes"
    ]
].copy()

display_df.columns = [
    "Giai đoạn",
    "Số phiên",
    "Trung bình (phút)",
    "Trung vị (phút)",
    "P90 (phút)"
]

st.dataframe(
    display_df,
    use_container_width=True,
    hide_index=True,
    column_config={
        "Số phiên": st.column_config.NumberColumn(
            format="%d"
        ),
        "Trung bình (phút)": st.column_config.NumberColumn(
            format="%.2f"
        ),
        "Trung vị (phút)": st.column_config.NumberColumn(
            format="%.2f"
        ),
        "P90 (phút)": st.column_config.NumberColumn(
            format="%.2f"
        )
    }
)

# ============================================================
# 8. BUSINESS INSIGHTS
# ============================================================

st.divider()

st.subheader("💡 Nhận xét từ dữ liệu")

if not view_cart.empty and not cart_purchase.empty:

    vc_median = float(
        view_cart.iloc[0]["median_minutes"]
    )

    cp_median = float(
        cart_purchase.iloc[0]["median_minutes"]
    )

    ratio = (
        cp_median / vc_median
        if vc_median > 0 else None
    )

    if ratio is not None:
        st.info(
            f"Trung vị thời gian Giỏ hàng → Mua hàng "
            f"là **{cp_median:.2f} phút**, "
            f"cao gấp **{ratio:.1f} lần** "
            f"giai đoạn Xem → Giỏ hàng "
            f"(**{vc_median:.2f} phút**)."
        )

    st.markdown(
        """
        **Diễn giải:**

        - Giai đoạn Giỏ hàng → Mua hàng có thời gian
          chuyển đổi trung vị dài hơn.
        - Chênh lệch giữa trung bình và trung vị cho
          thấy phân phối thời gian có thể bị lệch phải.
        - Do đó, không nên chỉ sử dụng giá trị trung bình
          để đánh giá hiệu suất chuyển đổi.

        **Hướng phân tích tiếp theo:**

        - Kết hợp với Funnel Analysis để xác định
          tỷ lệ rơi rụng ở từng giai đoạn.
        - Kiểm tra giả thuyết về trải nghiệm thanh toán,
          chi phí giao hàng và thao tác đặt hàng.
        - Đề xuất thử nghiệm A/B trước khi kết luận
          nguyên nhân hoặc hiệu quả của giải pháp.
        """
    )

st.warning(
    "Lưu ý: Đây là phân tích mô tả, không phải bằng chứng "
    "nhân quả. Thời gian chuyển đổi dài hơn không đồng nghĩa "
    "với việc đã xác định được nguyên nhân gây rời bỏ."
)
