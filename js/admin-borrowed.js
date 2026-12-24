
import { supabase } from "./supabase.js";

// =====================================
// ตัวแปรหลัก
// =====================================

let borrowedBooks = [];
let loading = false;
let returning = false;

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
// จัดการรูปปก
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
// แปลงวันที่เป็นภาษาไทย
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
// ตรวจสอบสิทธิ์ผู้ดูแล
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
// ตรวจสอบสถานะเกินกำหนด
// =====================================

function isOverdue(loan) {

    return new Date(loan.due_date).getTime()
        < Date.now();

}

// =====================================
// โหลดรายการยืม
// =====================================

async function loadBorrowedBooks() {

    if (loading) return false;

    loading = true;

    $("refreshBtn").disabled = true;

    showMessage("กำลังโหลดรายการยืม...");

    try {

        const { data, error } =
            await supabase.rpc(
                "get_admin_borrowed_books"
            );

        if (error) throw error;

        borrowedBooks = Array.isArray(data)
            ? data
            : [];

        renderStats();

        renderBorrowedBooks();

        $("borrowedContent").hidden = false;

        hideMessage();

        return true;

    } catch (error) {

        console.error(error);

        showMessage(
            "ไม่สามารถโหลดรายการยืมได้: " +
            error.message,
            "error"
        );

        return false;

    } finally {

        loading = false;

        $("refreshBtn").disabled = false;

    }

}

// =====================================
// แสดงสถิติ
// =====================================

function renderStats() {

    const total = borrowedBooks.length;

    const overdue = borrowedBooks.filter(
        loan => isOverdue(loan)
    ).length;

    const normal = total - overdue;

    $("totalBorrowed").textContent = total;

    $("normalBorrowed").textContent = normal;

    $("overdueBorrowed").textContent = overdue;

}

// =====================================
// ค้นหาและกรองข้อมูล
// =====================================

function getFilteredBooks() {

    const keyword =
        $("borrowedSearch")
            .value
            .trim()
            .toLowerCase();

    const filter =
        $("borrowedFilter").value;

    return borrowedBooks.filter(loan => {

        const searchText = [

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
            searchText.includes(keyword);

        const overdue = isOverdue(loan);

        let matchFilter = true;

        if (filter === "borrowed") {

            matchFilter = !overdue;

        }

        if (filter === "overdue") {

            matchFilter = overdue;

        }

        return matchSearch && matchFilter;

    });

}

// =====================================
// สถานะหนังสือ
// =====================================

function getStatus(loan) {

    if (isOverdue(loan)) {

        return `
            <span class="borrowed-status overdue">

                <i class="fa-solid fa-triangle-exclamation"></i>

                เกินกำหนดคืน

            </span>
        `;

    }

    return `
        <span class="borrowed-status normal">

            <i class="fa-solid fa-clock"></i>

            กำลังยืม

        </span>
    `;

}

// =====================================
// แสดงรายการหนังสือ
// =====================================

function renderBorrowedBooks() {

    const filtered = getFilteredBooks();

    const tbody = $("borrowedBody");

    $("borrowedResult").textContent =
        `พบ ${filtered.length} รายการ`;

    if (!filtered.length) {

        tbody.innerHTML = `

            <tr>

                <td colspan="8" class="borrowed-empty">

                    <i class="fa-solid fa-book-open"></i>

                    ไม่พบรายการหนังสือที่ถูกยืม

                </td>

            </tr>

        `;

        return;

    }

    tbody.innerHTML = filtered.map(loan => {

        return `

            <tr>

                <td>

                    ${escapeHTML(loan.loan_id)}

                </td>

                <td>

                    <img
                        class="borrowed-cover"
                        src="${escapeHTML(safeCover(loan.cover_url))}"
                        alt="${escapeHTML(loan.book_title)}">

                </td>

                <td>

                    <strong class="borrowed-book-title">

                        ${escapeHTML(loan.book_title)}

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

                    ${getStatus(loan)}

                </td>

                <td>

                    <button
                        type="button"
                        class="borrowed-return-btn"
                        data-loan-id="${escapeHTML(loan.loan_id)}">

                        <i class="fa-solid fa-check"></i>

                        รับคืนหนังสือ

                    </button>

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
// รับคืนหนังสือ
// =====================================

async function returnBook(loanId, button) {

    if (returning || loading) return;

    const loan = borrowedBooks.find(
        item => String(item.loan_id) === loanId
    );

    if (!loan) return;

    const confirmed = confirm(

        "ยืนยันการรับคืนหนังสือ\n\n" +

        `หนังสือ: ${loan.book_title}\n` +

        `สมาชิก: ${loan.member_name}\n\n` +

        "กรุณาตรวจสอบว่าได้รับหนังสือจริงแล้ว"

    );

    if (!confirmed) return;

    returning = true;

    button.disabled = true;

    $("refreshBtn").disabled = true;

    button.innerHTML = `
        <i class="fa-solid fa-spinner fa-spin"></i>
        กำลังบันทึก...
    `;

    try {

        const { error } =
            await supabase.rpc(
                "admin_return_book",
                {
                    p_loan_id: loanId
                }
            );

        if (error) throw error;

        const refreshed =
            await loadBorrowedBooks();

        showMessage(

            refreshed
                ? "รับคืนหนังสือสำเร็จ"
                : "รับคืนสำเร็จ แต่ไม่สามารถรีเฟรชข้อมูลได้",

            refreshed ? "success" : "error"

        );

    } catch (error) {

        console.error(error);

        showMessage(
            "ไม่สามารถรับคืนหนังสือได้: " +
            error.message,
            "error"
        );

    } finally {

        returning = false;

        button.disabled = false;

        $("refreshBtn").disabled = false;

        button.innerHTML = `
            <i class="fa-solid fa-check"></i>
            รับคืนหนังสือ
        `;

    }

}

// =====================================
// Event Listeners
// =====================================

function setupEvents() {

    $("borrowedSearch").addEventListener(
        "input",
        renderBorrowedBooks
    );

    $("borrowedFilter").addEventListener(
        "change",
        renderBorrowedBooks
    );

    $("resetBorrowedFilter").addEventListener(
        "click",
        () => {

            $("borrowedSearch").value = "";

            $("borrowedFilter").value = "all";

            renderBorrowedBooks();

        }
    );

    $("refreshBtn").addEventListener(
        "click",
        async () => {

            if (!returning) {

                await loadBorrowedBooks();

            }

        }
    );

    $("borrowedBody").addEventListener(
        "click",
        async event => {

            const button = event.target.closest(
                "button[data-loan-id]"
            );

            if (!button || button.disabled) return;

            await returnBook(
                button.dataset.loanId,
                button
            );

        }
    );

}

// =====================================
// Sidebar Mobile
// =====================================

function setupSidebar() {

    const toggle = $("menuToggle");

    const sidebar = $("adminSidebar");

    toggle.addEventListener("click", () => {

        const open =
            sidebar.classList.toggle("open");

        toggle.setAttribute(
            "aria-expanded",
            String(open)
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

    $("adminLogout").addEventListener(
        "click",
        async () => {

            if (returning) return;

            if (!confirm(
                "คุณต้องการออกจากระบบหรือไม่?"
            )) return;

            const button = $("adminLogout");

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

    await loadBorrowedBooks();

}

init().catch(error => {

    console.error(error);

    showMessage(
        "เกิดข้อผิดพลาด: " + error.message,
        "error"
    );

});
