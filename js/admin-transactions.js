
import { supabase } from "./supabase.js";

// =====================================
// ตัวแปรหลัก
// =====================================

let transactions = [];
let currentPage = 1;
let loading = false;

const PAGE_SIZE = 10;

const $ = id => document.getElementById(id);

// =====================================
// ป้องกัน HTML Injection
// =====================================

function escapeHTML(value) {

    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

}

// =====================================
// รูปปกสำรอง
// =====================================

const FALLBACK_COVER =
    "data:image/svg+xml," +
    encodeURIComponent(`
        <svg xmlns="http://www.w3.org/2000/svg"
             width="240" height="320">

            <rect width="240" height="320"
                  rx="12" fill="#FAF8EB"/>

            <rect x="65" y="80"
                  width="110" height="140"
                  rx="8" fill="#264DC6"/>

            <path d="M85 110 H155 M85 130 H155"
                  stroke="white" stroke-width="5"/>

            <text x="120" y="260"
                  text-anchor="middle"
                  fill="#264DC6"
                  font-size="16">

                SEVENBOOK

            </text>

        </svg>
    `);

// =====================================
// ตรวจสอบ URL รูปปก
// =====================================

function safeCover(value) {

    const path = String(value || "").trim();

    if (!path) return FALLBACK_COVER;

    try {

        const url = new URL(
            path,
            new URL("../", location.href)
        );

        if (
            url.protocol === "https:" ||
            (
                url.protocol === "http:" &&
                url.origin === location.origin
            )
        ) {

            return url.href;

        }

    } catch (error) {

        console.error(error);

    }

    return FALLBACK_COVER;

}

// =====================================
// แสดงวันที่ภาษาไทย
// =====================================

function formatDate(value) {

    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "-";
    }

    return new Intl.DateTimeFormat(
        "th-TH",
        {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: "Asia/Bangkok"
        }
    ).format(date);

}

// =====================================
// แปลงวันที่สำหรับตัวกรอง
// =====================================

function dateKey(value) {

    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    const parts = new Intl.DateTimeFormat(
        "en-CA",
        {
            timeZone: "Asia/Bangkok",
            year: "numeric",
            month: "2-digit",
            day: "2-digit"
        }
    ).formatToParts(date);

    const values = {};

    parts.forEach(part => {

        values[part.type] = part.value;

    });

    return `${values.year}-${values.month}-${values.day}`;

}

// =====================================
// ข้อความแจ้งเตือน
// =====================================

function showMessage(message, type = "info") {

    const box = $("adminMessage");

    box.textContent = message;

    box.className = `admin-message ${type}`;

    box.hidden = false;

}

function hideMessage() {

    $("adminMessage").hidden = true;

}

// =====================================
// ตรวจสอบสิทธิ์ Admin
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
        data: allowed,
        error: adminError
    } = await supabase.rpc("is_admin");

    if (adminError || allowed !== true) {

        showMessage(
            "คุณไม่มีสิทธิ์เข้าถึงระบบผู้ดูแล",
            "error"
        );

        return null;

    }

    const {
        data: profile,
        error: profileError
    } = await supabase
        .from("profiles")
        .select("full_name, username, role, status")
        .eq("id", user.id)
        .single();

    if (profileError || !profile) {

        showMessage(
            "ไม่สามารถโหลดข้อมูลผู้ดูแลระบบได้",
            "error"
        );

        return null;

    }

    $("adminName").textContent =
        profile.full_name ||
        profile.username ||
        "Admin";

    return profile;

}

// =====================================
// ตรวจสอบสถานะการยืมคืน
// =====================================

function getStatus(loan) {

    const dueTime =
        new Date(loan.due_date).getTime();

    if (loan.returned_at) {

        const returnedTime =
            new Date(loan.returned_at).getTime();

        if (returnedTime > dueTime) {

            return "returned_late";

        }

        return "returned";

    }

    if (dueTime < Date.now()) {

        return "overdue";

    }

    return "borrowed";

}

// =====================================
// ชื่อสถานะภาษาไทย
// =====================================

function statusLabel(status) {

    const labels = {

        borrowed: "กำลังยืม",

        overdue: "เกินกำหนดคืน",

        returned: "คืนตรงเวลา",

        returned_late: "คืนล่าช้า"

    };

    return labels[status] || "-";

}

// =====================================
// แสดงป้ายสถานะ
// =====================================

function renderStatus(loan) {

    const status = getStatus(loan);

    const styles = {

        borrowed: {
            className: "borrowed",
            icon: "fa-clock"
        },

        overdue: {
            className: "overdue",
            icon: "fa-triangle-exclamation"
        },

        returned: {
            className: "returned",
            icon: "fa-circle-check"
        },

        returned_late: {
            className: "returned-late",
            icon: "fa-clock-rotate-left"
        }

    };

    const style = styles[status];

    return `

        <span class="transaction-status ${style.className}">

            <i class="fa-solid ${style.icon}"></i>

            ${statusLabel(status)}

        </span>

    `;

}

// =====================================
// โหลดประวัติทั้งหมด
// =====================================

async function loadTransactions() {

    if (loading) return;

    loading = true;

    $("refreshBtn").disabled = true;

    $("exportBtn").disabled = true;

    showMessage("กำลังโหลดประวัติการยืม–คืน...");

    try {

        const allRows = [];

        const batchSize = 500;

        let offset = 0;

        // โหลดข้อมูลเป็นชุด
        // เพื่อรองรับประวัติจำนวนมาก

        while (true) {

            const { data, error } =
                await supabase
                    .rpc("get_admin_transactions")
                    .order("borrow_date", {
                        ascending: false
                    })
                    .order("loan_id", {
                        ascending: false
                    })
                    .range(
                        offset,
                        offset + batchSize - 1
                    );

            if (error) throw error;

            const rows = Array.isArray(data)
                ? data
                : [];

            allRows.push(...rows);

            if (rows.length < batchSize) {

                break;

            }

            offset += batchSize;

        }

        transactions = allRows;

        currentPage = 1;

        renderStats();

        renderTransactions();

        $("transactionsContent").hidden = false;

        hideMessage();

    } catch (error) {

        console.error(error);

        transactions = [];

        $("transactionsContent").hidden = true;

        showMessage(
            "ไม่สามารถโหลดประวัติได้: " +
            error.message,
            "error"
        );

    } finally {

        loading = false;

        $("refreshBtn").disabled = false;

        $("exportBtn").disabled =
            getFilteredTransactions().length === 0;

    }

}

// =====================================
// แสดงสถิติ
// =====================================

function renderStats() {

    let active = 0;
    let returned = 0;
    let overdue = 0;

    transactions.forEach(loan => {

        const status = getStatus(loan);

        if (status === "borrowed") {

            active++;

        } else if (status === "overdue") {

            overdue++;

        } else {

            returned++;

        }

    });

    $("totalTransactions").textContent =
        transactions.length;

    $("activeTransactions").textContent =
        active;

    $("returnedTransactions").textContent =
        returned;

    $("overdueTransactions").textContent =
        overdue;

}

// =====================================
// ค้นหาและกรองข้อมูล
// =====================================

function getFilteredTransactions() {

    const keyword =
        $("transactionSearch")
            .value
            .trim()
            .toLowerCase();

    const filter =
        $("transactionFilter").value;

    const start =
        $("startDate").value;

    const end =
        $("endDate").value;

    if (start && end && start > end) {

        return [];

    }

    return transactions.filter(loan => {

        const text = [

            loan.loan_id,
            loan.book_id,
            loan.book_title,
            loan.member_name,
            loan.member_email

        ]
        .map(value =>
            String(value ?? "").toLowerCase()
        )
        .join(" ");

        const matchSearch =
            text.includes(keyword);

        const matchStatus =
            filter === "all" ||
            getStatus(loan) === filter;

        const borrowDay =
            dateKey(loan.borrow_date);

        const matchStart =
            !start ||
            (borrowDay && borrowDay >= start);

        const matchEnd =
            !end ||
            (borrowDay && borrowDay <= end);

        return (

            matchSearch &&
            matchStatus &&
            matchStart &&
            matchEnd

        );

    });

}

// =====================================
// แสดงรายการในตาราง
// =====================================

function renderTransactions() {

    const filtered =
        getFilteredTransactions();

    const totalPages = Math.max(
        1,
        Math.ceil(filtered.length / PAGE_SIZE)
    );

    currentPage = Math.min(
        Math.max(currentPage, 1),
        totalPages
    );

    const startIndex =
        (currentPage - 1) * PAGE_SIZE;

    const pageRows = filtered.slice(
        startIndex,
        startIndex + PAGE_SIZE
    );

    const tbody =
        $("transactionsBody");

    $("transactionResult").textContent =
        `พบ ${filtered.length} รายการ ` +
        `จากทั้งหมด ${transactions.length} รายการ`;

    $("pageInfo").textContent =
        `หน้า ${currentPage} / ${totalPages}`;

    $("prevPage").disabled =
        currentPage <= 1;

    $("nextPage").disabled =
        currentPage >= totalPages;

    $("exportBtn").disabled =
        loading || filtered.length === 0;

    if (!pageRows.length) {

        tbody.innerHTML = `

            <tr>

                <td colspan="8"
                    class="borrowed-empty">

                    <i class="fa-solid fa-clock-rotate-left"></i>

                    ไม่พบประวัติการยืม–คืนหนังสือ

                </td>

            </tr>

        `;

        return;

    }

    tbody.innerHTML = pageRows.map(loan => {

        return `

            <tr>

                <td>

                    ${escapeHTML(loan.loan_id)}

                </td>

                <td>

                    <img
                        class="borrowed-cover"
                        src="${escapeHTML(safeCover(loan.cover_url))}"
                        alt="${escapeHTML(loan.book_title || "หนังสือ")}"
                        loading="lazy">

                </td>

                <td>

                    <strong class="borrowed-book-title">

                        ${escapeHTML(loan.book_title || "-")}

                    </strong>

                </td>

                <td>

                    <span class="borrowed-member-name">

                        ${escapeHTML(loan.member_name || "-")}

                    </span>

                    <small class="borrowed-member-email">

                        ${escapeHTML(loan.member_email || "-")}

                    </small>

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

                    ${renderStatus(loan)}

                </td>

            </tr>

        `;

    }).join("");

    tbody.querySelectorAll("img").forEach(img => {

        const fallback = () => {

            img.src = FALLBACK_COVER;

        };

        img.addEventListener(
            "error",
            fallback,
            { once: true }
        );

        if (img.complete && img.naturalWidth === 0) {

            fallback();

        }

    });

}

// =====================================
// จัดรูปแบบข้อมูล CSV
// =====================================

function csvCell(value) {

    let text = String(value ?? "");

    // ป้องกันข้อมูลถูกตีความเป็นสูตร Excel

    if (/^[\s]*[=+\-@]/.test(text) ||
        /^[\t\r\n]/.test(text)) {

        text = "'" + text;

    }

    return '"' +
        text.replace(/"/g, '""') +
        '"';

}

// =====================================
// ส่งออก CSV
// =====================================

function exportCSV() {

    if (loading) return;

    const rows =
        getFilteredTransactions();

    if (!rows.length) {

        showMessage(
            "ไม่มีข้อมูลสำหรับส่งออก",
            "error"
        );

        return;

    }

    const headers = [

        "รหัสการยืม",
        "รหัสหนังสือ",
        "ชื่อหนังสือ",
        "ชื่อสมาชิก",
        "อีเมลสมาชิก",
        "วันที่ยืม",
        "กำหนดคืน",
        "วันที่คืนจริง",
        "สถานะ"

    ];

    const data = rows.map(loan => [

        loan.loan_id,

        loan.book_id,

        loan.book_title,

        loan.member_name,

        loan.member_email,

        dateKey(loan.borrow_date),

        dateKey(loan.due_date),

        dateKey(loan.returned_at),

        statusLabel(getStatus(loan))

    ]);

    const csv = [

        headers.map(csvCell).join(","),

        ...data.map(row =>
            row.map(csvCell).join(",")
        )

    ].join("\r\n");

    // BOM สำหรับรองรับภาษาไทยใน Excel

    const blob = new Blob(
        ["\uFEFF", csv],
        {
            type: "text/csv;charset=utf-8;"
        }
    );

    const url =
        URL.createObjectURL(blob);

    const link =
        document.createElement("a");

    link.href = url;

    link.download =
        `SEVENBOOK-transactions-${dateKey(new Date())}.csv`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {

        URL.revokeObjectURL(url);

    }, 1000);

    showMessage(
        `สร้างไฟล์ CSV จำนวน ${rows.length} รายการแล้ว`,
        "success"
    );

}

// =====================================
// เปลี่ยนตัวกรอง
// =====================================

function applyFilters() {

    currentPage = 1;

    const start = $("startDate").value;

    const end = $("endDate").value;

    if (start && end && start > end) {

        showMessage(
            "วันที่สิ้นสุดต้องไม่น้อยกว่าวันที่เริ่มต้น",
            "error"
        );

    } else if (!loading) {

        hideMessage();

    }

    renderTransactions();

}

// =====================================
// Event Listeners
// =====================================

function setupEvents() {

    $("transactionSearch").addEventListener(
        "input",
        applyFilters
    );

    $("transactionFilter").addEventListener(
        "change",
        applyFilters
    );

    $("startDate").addEventListener(
        "change",
        applyFilters
    );

    $("endDate").addEventListener(
        "change",
        applyFilters
    );

    $("resetFilter").addEventListener(
        "click",
        () => {

            $("transactionSearch").value = "";

            $("transactionFilter").value = "all";

            $("startDate").value = "";

            $("endDate").value = "";

            applyFilters();

        }
    );

    $("refreshBtn").addEventListener(
        "click",
        loadTransactions
    );

    $("exportBtn").addEventListener(
        "click",
        exportCSV
    );

    $("prevPage").addEventListener(
        "click",
        () => {

            if (currentPage > 1) {

                currentPage--;

                renderTransactions();

            }

        }
    );

    $("nextPage").addEventListener(
        "click",
        () => {

            const totalPages = Math.max(
                1,
                Math.ceil(
                    getFilteredTransactions().length /
                    PAGE_SIZE
                )
            );

            if (currentPage < totalPages) {

                currentPage++;

                renderTransactions();

            }

        }
    );

}

// =====================================
// Sidebar Mobile
// =====================================

function setupSidebar() {

    const toggle =
        $("menuToggle");

    const sidebar =
        $("adminSidebar");

    toggle.addEventListener(
        "click",
        () => {

            const open =
                sidebar.classList.toggle("open");

            toggle.setAttribute(
                "aria-expanded",
                String(open)
            );

        }
    );

    document.addEventListener(
        "click",
        event => {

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

        }
    );

}

// =====================================
// ออกจากระบบ
// =====================================

function setupLogout() {

    $("adminLogout").addEventListener(
        "click",
        async () => {

            if (!confirm(
                "คุณต้องการออกจากระบบหรือไม่?"
            )) return;

            const button =
                $("adminLogout");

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

        }
    );

}

// =====================================
// เริ่มต้นระบบ
// =====================================

async function init() {

    setupSidebar();

    setupLogout();

    const admin = await requireAdmin();

    if (!admin) return;

    setupEvents();

    await loadTransactions();

}

init().catch(error => {

    console.error(error);

    showMessage(
        "เกิดข้อผิดพลาด: " +
        error.message,
        "error"
    );

});
