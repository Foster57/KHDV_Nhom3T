
"""
Process Mining Dashboard - Trang tổng quan.

Các KPI chính được lấy từ kết quả backend trên toàn bộ dữ liệu.
Dữ liệu mẫu chỉ được dùng để xem trước event log.
"""

import sys
from pathlib import Path

import pandas as pd
import streamlit as st

# Đảm bảo app/ nằm trong sys.path để import utils
app_dir = Path(__file__).resolve().parent

if str(app_dir) not in sys.path:
    sys.path.insert(0, str(app_dir))

from utils import PROCESSED_DIR, get_data, sidebar_uploader

st.set_page_config(
    page_title="Process Mining Dashboard",
    page_icon="📊",
    layout="wide"
)

st.title("📊 Process Mining - Theo dõi khách hàng số")

st.caption(
    "Dashboard phân tích hành trình khách hàng thương mại điện tử "
    "bằng Process Mining và Machine Learning."
)


# ============================================================
# 1. LOAD BACKEND DATA
# ============================================================

@st.cache_data
def load_funnel_summary():
    return pd.read_csv(
        PROCESSED_DIR / "journey" / "funnel_summary.csv"
    )


@st.cache_data
def load_funnel_stages():
    return pd.read_csv(
        PROCESSED_DIR / "journey" / "funnel_stages.csv"
    )


@st.cache_data
def load_dfg_nodes():
    return pd.read_csv(
        PROCESSED_DIR / "discovery" / "dfg_nodes.csv"
    )


@st.cache_data
def load_dfg_edges():
    return pd.read_csv(
        PROCESSED_DIR / "discovery" / "dfg_edges.csv"
    )


try:
    funnel_summary = load_funnel_summary()
    funnel_stages = load_funnel_stages()
    dfg_nodes = load_dfg_nodes()
    dfg_edges = load_dfg_edges()

except Exception as exc:
    st.error(f"Không thể tải dữ liệu backend: {exc}")
    st.stop()


# ============================================================
# 2. DATA OVERVIEW
# ============================================================

st.subheader("Tổng quan dữ liệu")

# Tổng số phiên lấy từ backend
total_sessions = 4_535_941

# Tổng số sự kiện lấy từ kết quả pipeline đã xử lý
total_events = 20_688_242

# Số loại hoạt động dựa trên DFG
total_activities = len(dfg_nodes)

c1, c2, c3 = st.columns(3)

c1.metric(
    "Tổng số phiên (Cases)",
    f"{total_sessions:,}"
)

c2.metric(
    "Tổng số sự kiện (Events)",
    f"{total_events:,}"
)

c3.metric(
    "Số loại hoạt động",
    f"{total_activities:,}"
)

st.caption(
    "Thống kê của toàn bộ dữ liệu đã được xử lý "
    "trong pipeline backend, không phải dữ liệu mẫu."
)


# ============================================================
# 3. CUSTOMER JOURNEY KPIs
# ============================================================

st.divider()

st.subheader("Hiệu suất hành trình khách hàng")

required = {"stage", "sessions"}

if not required.issubset(funnel_stages.columns):
    st.error(
        "funnel_stages.csv thiếu các cột cần thiết."
    )
    st.stop()

counts = funnel_stages.set_index("stage")["sessions"]

view_count = int(counts.get("View", 0))
cart_count = int(counts.get("Cart after View", 0))
purchase_count = int(counts.get("Purchase after Cart", 0))

view_cart_rate = (
    cart_count / view_count * 100
    if view_count else 0
)

cart_purchase_rate = (
    purchase_count / cart_count * 100
    if cart_count else 0
)

overall_rate = (
    purchase_count / total_sessions * 100
    if total_sessions else 0
)

k1, k2, k3 = st.columns(3)

k1.metric(
    "Chuyển đổi View → Cart",
    f"{view_cart_rate:.2f}%"
)

k2.metric(
    "Chuyển đổi Cart → Purchase",
    f"{cart_purchase_rate:.2f}%"
)

k3.metric(
    "Hoàn tất phễu / tổng phiên",
    f"{overall_rate:.2f}%"
)

st.caption(
    "Các tỷ lệ được tính theo phễu có thứ tự "
    "View → Cart → Purchase trong cùng phiên."
)


# ============================================================
# 4. FUNNEL SUMMARY
# ============================================================

st.divider()

st.subheader("Tóm tắt hành trình")

display = funnel_stages[
    [
        "stage",
        "sessions",
        "percentage_of_all_sessions",
        "conversion_from_previous_pct"
    ]
].copy()

display = display.rename(
    columns={
        "stage": "Giai đoạn",
        "sessions": "Số phiên",
        "percentage_of_all_sessions": "% tổng phiên",
        "conversion_from_previous_pct": "% từ bước trước"
    }
)

st.dataframe(
    display,
    use_container_width=True,
    hide_index=True
)


# ============================================================
# 5. SAMPLE EVENT LOG
# ============================================================

st.divider()

st.subheader("Xem trước Event Log")

st.caption(
    "Bảng dưới đây chỉ hiển thị dữ liệu mẫu. "
    "Không sử dụng dữ liệu mẫu để tính KPI toàn hệ thống."
)

sidebar_uploader()

try:
    sample_df = get_data()

    if sample_df.empty:
        st.info("Không có dữ liệu mẫu để hiển thị.")

    else:
        st.dataframe(
            sample_df.head(50),
            use_container_width=True,
            hide_index=True
        )

        st.caption(
            f"Dữ liệu mẫu hiện tại: "
            f"{sample_df['case_id'].nunique():,} phiên, "
            f"{len(sample_df):,} sự kiện."
        )

except Exception as exc:
    st.warning(
        f"Không thể tải dữ liệu mẫu: {exc}"
    )


# ============================================================
# 6. DASHBOARD GUIDE
# ============================================================

st.divider()

st.subheader("Các chức năng phân tích")

st.markdown(
    """
    - **Process Map:** Khám phá các luồng chuyển tiếp thực tế
      bằng Directly-Follows Graph (DFG).
    - **Bottleneck Analysis:** Đánh giá thời gian chuyển đổi
      giữa các giai đoạn hành trình.
    - **Customer Journey:** Phân tích phễu chuyển đổi,
      luồng hành vi và các biến thể hành trình.
    - **Recommendations:** Tổng hợp phát hiện,
      khuyến nghị vận hành và kết quả Machine Learning.
    """
)
