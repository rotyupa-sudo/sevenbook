
import { supabase } from "./supabase.js";

import { escapeHTML } from "./layout.js";

let currentAdmin = null;
let loanChart = null;

// =====================================
// แสดงข้อความแจ้งเตือน
// =====================================

function showMessage(message, type = "info") {

    const box =
        document.getElementById("adminMessage");

    box.textContent = message;

    box.className = `admin-message ${type}`;

    box.hidden = false;

}

// =====================================
// จัดรูปแบบวันที่
// =====================================

function formatDate(date) {

    if (!date) return "-";

    return new Date(date).toLocaleDateString(
        "th-TH",
        {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Bangkok"
        }
    );

}

function formatNumber(number) {

    return Number(number || 0)
        .toLocaleString("th-TH");

}

// =====================================
// ตรวจสอบสิทธิ์ผู้ดูแลระบบ
// =====================================

async function requireAdmin() {

    const {
        data: { user },
        error
    } = await supabase.auth.getUser();

    if (error || !user) {

        location.replace("../login.html");

        return null;

    }

    const {
        data: profile,
        error: profileError
    } = await supabase
        .from("profiles")
        .select("id, full_name, username, role, status")
        .eq("id", user.id)
        .single();

    if (profileError || !profile) {

        showMessage(
            "ไม่สามารถโหลดข้อมูลบัญชีผู้ดูแลได้",
            "error"
        );

        return null;

    }

    const {
        data: allowed,
        error: permissionError
    } = await supabase.rpc("is_admin");

    if (
        permissionError ||
        allowed !== true ||
        profile.role !== "admin" ||
        profile.status !== "active"
    ) {

        showMessage(
            "คุณไม่มีสิทธิ์เข้าถึงระบบผู้ดูแล",
            "error"
        );

        setTimeout(() => {

            location.replace("../index.html");

        }, 2000);

        return null;

    }

    return profile;

}

// =====================================
// แสดงข้อมูลผู้ดูแล
// =====================================

function renderAdminProfile() {

    const name =
        currentAdmin.full_name ||
        currentAdmin.username ||
        "Admin";

    document.getElementById("adminName")
        .textContent = name;

    document.getElementById("welcomeAdmin")
        .textContent = name;

    document.getElementById("dashboardDate")
        .textContent = new Date().toLocaleDateString(
            "th-TH",
            {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
                timeZone: "Asia/Bangkok"
            }
        );

}

// =====================================
// แสดงตัวเลขสถิติ
// =====================================

function renderStats(data) {

    const stats = {

        totalBooks: data.total_books,

        totalMembers: data.total_members,

        activeLoans: data.active_loans,

        availableBooks: data.available_books,

        totalCopies: data.total_copies,

        overdueLoans: data.overdue_loans,

        returnedLoans: data.returned_loans

    };

    Object.entries(stats).forEach(
        ([id, value]) => {

            document.getElementById(id)
                .textContent = formatNumber(value);

        }
    );

}

// =====================================
// สร้างกราฟสถิติ
// =====================================

function renderChart(stats) {

    const canvas =
        document.getElementById("loanChart");

    if (!window.Chart) {

        const message =
            document.createElement("p");

        message.textContent =
            "ไม่สามารถโหลดกราฟได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ต";

        canvas.replaceWith(message);

        return;

    }

    if (loanChart) {

        loanChart.destroy();

    }

    const labels = stats.map(item => {

        return new Date(
            item.date + "T12:00:00+07:00"
        ).toLocaleDateString(
            "th-TH",
            {
                day: "numeric",
                month: "short",
                timeZone: "Asia/Bangkok"
            }
        );

    });

    window.Chart.defaults.font.family = "Kanit";

    loanChart = new window.Chart(canvas, {

        type: "bar",

        data: {

            labels: labels,

            datasets: [

                {

                    label: "ยืมหนังสือ",

                    data: stats.map(
                        item => Number(item.borrowed)
                    ),

                    backgroundColor: "#264DC6",

                    borderRadius: 7,

                    maxBarThickness: 35

                },

                {

                    label: "คืนหนังสือ",

                    data: stats.map(
                        item => Number(item.returned)
                    ),

                    backgroundColor: "#FFC41D",

                    borderRadius: 7,

                    maxBarThickness: 35

                }

            ]

        },

        options: {

            responsive: true,

            maintainAspectRatio: false,

            plugins: {

                legend: {

                    position: "top",

                    labels: {

                        usePointStyle: true,

                        padding: 20

                    }

                }

            },

            scales: {

                y: {

                    beginAtZero: true,

                    ticks: {

                        precision: 0

                    },

                    grid: {

                        color: "#EEEEEE"

                    }

                },

                x: {

                    grid: {

                        display: false

                    }

                }

            }

        }

    });

}

// =====================================
// สถานะรายการยืม
// =====================================

function getStatus(status) {

    switch (status) {

        case "returned":

            return `
                <span class="admin-status status-returned">
                    คืนแล้ว
                </span>
            `;

        case "overdue":

            return `
                <span class="admin-status status-overdue">
                    เกินกำหนด
                </span>
            `;

        case "active":

            return `
                <span class="admin-status status-active">
                    กำลังยืม
                </span>
            `;

        default:

            return "-";

    }

}

// =====================================
// แสดงรายการยืมล่าสุด
// =====================================

function renderRecentLoans(loans) {

    const tbody =
        document.getElementById("recentLoansBody");

    if (!loans.length) {

        tbody.innerHTML = `

            <tr>

                <td colspan="7"
                    style="text-align:center;padding:35px">

                    ยังไม่มีรายการยืม–คืนหนังสือ

                </td>

            </tr>

        `;

        return;

    }

    tbody.innerHTML = loans.map((loan, index) => {

        return `

            <tr>

                <td>${index + 1}</td>

                <td>

                    ${escapeHTML(
                        loan.title || "ไม่พบชื่อหนังสือ"
                    )}

                </td>

                <td>

                    ${escapeHTML(
                        loan.full_name || "ไม่พบชื่อสมาชิก"
                    )}

                </td>

                <td>

                    ${formatDate(loan.borrow_date)}

                </td>

                <td>

                    ${formatDate(loan.due_date)}

                </td>

                <td>

                    ${formatDate(loan.returned_at)}

                </td>

                <td>

                    ${getStatus(loan.loan_status)}

                </td>

            </tr>

        `;

    }).join("");

}

// =====================================
// โหลดข้อมูล Dashboard
// =====================================

async function loadDashboard() {

    showMessage("กำลังโหลดข้อมูลระบบ...");

    try {

        const { data, error } =
            await supabase.rpc(
                "get_admin_dashboard"
            );

        if (error) throw error;

        if (!data) {

            throw new Error(
                "ไม่พบข้อมูล Dashboard"
            );

        }

        renderStats(data);

        renderRecentLoans(
            data.recent_loans || []
        );

        document.getElementById("dashboardContent")
            .hidden = false;

        renderChart(
            data.daily_stats || []
        );

        document.getElementById("adminMessage")
            .hidden = true;

    } catch (error) {

        console.error(error);

        showMessage(

            "ไม่สามารถโหลดข้อมูลได้: " +
            error.message,

            "error"

        );

    }

}

// =====================================
// เปิดและปิดเมนูมือถือ
// =====================================

function setupSidebar() {

    const toggle =
        document.getElementById("menuToggle");

    const sidebar =
        document.getElementById("adminSidebar");

    toggle.addEventListener("click", () => {

        const isOpen =
            sidebar.classList.toggle("open");

        toggle.setAttribute(
            "aria-expanded",
            String(isOpen)
        );

    });

    document.addEventListener("click", event => {

        if (
            sidebar.classList.contains("open") &&
            !sidebar.contains(event.target) &&
            !toggle.contains(event.target)
        ) {

            sidebar.classList.remove("open");

            toggle.setAttribute(
                "aria-expanded",
                "false"
            );

        }

    });

}

// =====================================
// ออกจากระบบ
// =====================================

function setupLogout() {

    const button =
        document.getElementById("adminLogout");

    button.addEventListener("click", async () => {

        const confirmed = confirm(
            "คุณต้องการออกจากระบบหรือไม่?"
        );

        if (!confirmed) return;

        button.disabled = true;

        const { error } =
            await supabase.auth.signOut();

        if (error) {

            showMessage(
                error.message,
                "error"
            );

            button.disabled = false;

            return;

        }

        location.replace("../login.html");

    });

}

// =====================================
// เริ่มต้นการทำงาน
// =====================================

async function init() {

    setupSidebar();

    setupLogout();

    currentAdmin = await requireAdmin();

    if (!currentAdmin) return;

    renderAdminProfile();

    await loadDashboard();

}

init().catch(error => {

    console.error(error);

    showMessage(

        "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ",

        "error"

    );

});
