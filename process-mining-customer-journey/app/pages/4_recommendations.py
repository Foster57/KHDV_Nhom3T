
"""
Recommendations Dashboard
Sử dụng kết quả từ backend:
- recommendations/recommendations.csv
- performance/performance_within_24h.csv
- ml/decision_tree_metrics.csv
- ml/decision_tree_importance.csv
"""

import sys
from pathlib import Path

import streamlit as st
import pandas as pd

# Đảm bảo app/ nằm trong sys.path để import utils
app_dir = Path(__file__).resolve().parent.parent
if str(app_dir) not in sys.path:
    sys.path.insert(0, str(app_dir))

from utils import PROCESSED_DIR

st.set_page_config(
    page_title="Recommendations",
    layout="wide"
)

st.title("💡 Khuyến nghị vận hành")

ROOT = Path(__file__).resolve().parent.parent.parent
dt_img = ROOT / "image" / "decision_tree.png"
journey_img = ROOT / "image" / "theoretical_customer_journey.png"


# ============================================================
# LOAD BACKEND DATA
# ============================================================

@st.cache_data
def load_recommendations():
    return pd.read_csv(
        PROCESSED_DIR
        / "recommendations"
        / "recommendations.csv"
    )


@st.cache_data
def load_performance():
    return pd.read_csv(
        PROCESSED_DIR
        / "performance"
        / "performance_within_24h.csv"
    )


@st.cache_data
def load_ml_metrics():
    return pd.read_csv(
        PROCESSED_DIR
        / "ml"
        / "decision_tree_metrics.csv"
    )


@st.cache_data
def load_ml_importance():
    return pd.read_csv(
        PROCESSED_DIR
        / "ml"
        / "decision_tree_importance.csv"
    )


try:
    recommendations = load_recommendations()
except Exception as exc:
    st.error(
        f"Không đọc được kết quả Recommendation Engine: {exc}"
    )
    st.stop()


# ============================================================
# 1. DECISION TREE / ROOT CAUSE ANALYSIS
# ============================================================

st.subheader(
    "Cây quyết định & Phân tích nguyên nhân gốc rễ "
    "(Root Cause Analysis)"
)

if dt_img.exists():
    st.image(
        str(dt_img),
        caption="Trực quan hóa cây quyết định",
        use_container_width=True
    )

elif journey_img.exists():
    st.image(
        str(journey_img),
        caption="Hành trình khách hàng tham chiếu",
        use_container_width=True
    )
    st.caption(
        "Đây là sơ đồ hành trình lý thuyết, "
        "không phải cây quyết định được huấn luyện."
    )

else:
    st.info(
        "Chưa có ảnh cây quyết định. "
        "Các kết quả Machine Learning được trình bày bên dưới."
    )


# ============================================================
# 2. AUTOMATIC FINDINGS FROM BACKEND
# ============================================================

st.subheader("Phát hiện tự động từ dữ liệu")

try:
    performance = load_performance()

    required = {
        "transition",
        "sessions_within_24h",
        "avg_seconds_within_24h",
        "median_seconds_within_24h"
    }

    if required.issubset(performance.columns):

        cart_purchase = performance[
            performance["transition"] == "Cart to Purchase"
        ]

        view_cart = performance[
            performance["transition"] == "View to Cart"
        ]

        if not cart_purchase.empty and not view_cart.empty:

            cp_median = (
                cart_purchase.iloc[0][
                    "median_seconds_within_24h"
                ] / 60
            )

            vc_median = (
                view_cart.iloc[0][
                    "median_seconds_within_24h"
                ] / 60
            )

            st.warning(
                f"**Phát hiện về thời gian chuyển đổi:** "
                f"Trung vị Giỏ hàng → Mua hàng là "
                f"**{cp_median:.2f} phút**, "
                f"so với **{vc_median:.2f} phút** "
                f"ở giai đoạn Xem → Giỏ hàng."
            )

            st.caption(
                "Chỉ xét các khoảng chuyển đổi không quá 24 giờ. "
                "Thời gian dài hơn chưa chứng minh được "
                "nguyên nhân gây rơi rụng."
            )

    else:
        st.info(
            "Chưa đủ các cột cần thiết để phân tích thời gian."
        )

except Exception as exc:
    st.info(
        f"Không thể tải kết quả Performance Analysis: {exc}"
    )


# ============================================================
# 3. RECOMMENDATION ENGINE
# ============================================================

st.subheader("Quy tắc khuyến nghị hành động")

if recommendations.empty:
    st.info("Recommendation Engine chưa xuất khuyến nghị.")

else:
    # Hiển thị đúng dữ liệu backend, không tạo quy tắc giả.
    priority_order = {
        "high": 0,
        "medium": 1,
        "low": 2,
        "cao": 0,
        "trung bình": 1,
        "thấp": 2
    }

    display = recommendations.copy()

    if "priority" in display.columns:
        display["_priority_order"] = (
            display["priority"]
            .astype(str)
            .str.lower()
            .map(priority_order)
            .fillna(99)
        )

        display = display.sort_values(
            "_priority_order"
        ).drop(columns="_priority_order")

    # Chọn các cột có trong kết quả thực tế
    preferred_columns = [
        "rule_id",
        "title",
        "evidence",
        "interpretation",
        "recommended_action",
        "validation_plan",
        "priority",
        "recommendation_type"
    ]

    available_columns = [
        col for col in preferred_columns
        if col in display.columns
    ]

    if available_columns:
        display = display[available_columns]

    display = display.rename(
        columns={
            "rule_id": "Mã quy tắc",
            "title": "Vấn đề",
            "evidence": "Bằng chứng",
            "interpretation": "Diễn giải",
            "recommended_action": "Khuyến nghị",
            "validation_plan": "Cách kiểm chứng",
            "priority": "Ưu tiên",
            "recommendation_type": "Loại khuyến nghị"
        }
    )

    st.dataframe(
        display,
        use_container_width=True,
        hide_index=True
    )

    st.caption(
        "Các khuyến nghị được tạo từ quy tắc phân tích "
        "và kết quả backend. Đây là các giả thuyết "
        "cần kiểm chứng, chưa phải bằng chứng "
        "rằng giải pháp chắc chắn làm tăng chuyển đổi."
    )


# ============================================================
# 4. MACHINE LEARNING RESULTS
# ============================================================

st.divider()

st.subheader("Đánh giá mô hình Machine Learning")

try:
    metrics = load_ml_metrics()

    if metrics.empty:
        st.info("Chưa có kết quả đánh giá Decision Tree.")

    else:
        st.dataframe(
            metrics,
            use_container_width=True,
            hide_index=True
        )

        st.caption(
            "Decision Tree được dùng để nghiên cứu "
            "khả năng dự đoán mua hàng sau khi thêm giỏ. "
            "ROC-AUC khoảng 0.52 cho thấy khả năng "
            "phân biệt hai lớp còn yếu; "
            "không nên dùng mô hình hiện tại "
            "để tự động quyết định can thiệp khách hàng."
        )

except Exception as exc:
    st.info(
        f"Không thể đọc kết quả Decision Tree: {exc}"
    )


try:
    importance = load_ml_importance()

    if not importance.empty:

        st.markdown("**Mức độ quan trọng của đặc trưng**")

        st.dataframe(
            importance,
            use_container_width=True,
            hide_index=True
        )

        st.caption(
            "Feature importance mô tả mức đóng góp "
            "của đặc trưng trong mô hình, "
            "không chứng minh quan hệ nhân quả."
        )

except Exception as exc:
    st.info(
        f"Không thể đọc Feature Importance: {exc}"
    )
