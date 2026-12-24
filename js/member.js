
import { supabase } from "./supabase.js";

import {
    loadLayout,
    escapeHTML,
    safeCover
} from "./layout.js";

const page = document.body.dataset.page;

let currentUser = null;
let currentProfile = null;
let allLoans = [];

let currentFilter = "all";
let searchKeyword = "";

// =====================================
// ฟังก์ชันพื้นฐาน
// =====================================

function setText(id, value) {

    const element = document.getElementById(id);

    if (element) {
        element.textContent = value ?? "-";
    }

}

function showMessage(message, type = "error") {

    const box =
        document.getElementById("memberMessage");

    if (!box) return;

    box.textContent = message;
    box.className = `auth-message ${type}`;
    box.hidden = false;

}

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

function isOverdue(loan) {

    return !loan.returned_at &&
        new Date(loan.due_date).getTime() < Date.now();

}

function setupImageFallback(container) {

    container.querySelectorAll("img")
        .forEach(img => {

            const fallback = () => {

                img.removeEventListener(
                    "error", fallback
                );

                img.src = "images/placeholder.svg";

            };

            img.addEventListener("error", fallback);

            if (img.complete && !img.naturalWidth) {
                fallback();
            }

        });

}

// =====================================
// ตรวจสอบสมาชิก
// =====================================

async function requireMember() {

    const { data: { user }, error } =
        await supabase.auth.getUser();

    if (error || !user) {

        const next =
            location.pathname.split("/").pop()
            + location.search;

        location.replace(
            "login.html?next=" +
            encodeURIComponent(next)
        );

        return false;

    }

    currentUser = user;

    const { data: profile, error: profileError } =
        await supabase
            .from("profiles")
            .select("*")
            .eq("id", user.id)
            .single();

    if (profileError || !profile) {

        showMessage(
            "ไม่พบข้อมูลสมาชิกในระบบ"
        );

        return false;

    }

    if (profile.status !== "active") {

        showMessage(
            "บัญชีนี้ไม่สามารถใช้งานได้"
        );

        return false;

    }

    currentProfile = profile;

    return true;

}

// =====================================
// โหลดรายการยืมทั้งหมดของสมาชิก
// =====================================

async function loadMemberLoans() {

    const { data, error } =
        await supabase
            .from("loans")
            .select(`
                id,
                user_id,
                book_id,
                borrow_date,
                due_date,
                returned_at,
                books (
                    title,
                    author,
                    cover_url
                )
            `)
            .eq("user_id", currentUser.id)
            .order("borrow_date", {
                ascending: false
            });

    if (error) throw error;

    allLoans = data || [];

}

// =====================================
// คำนวณสถิติ
// =====================================

function getStatistics() {

    return {

        total: allLoans.length,

        active: allLoans.filter(
            loan => !loan.returned_at
        ).length,

        returned: allLoans.filter(
            loan => loan.returned_at
        ).length,

        overdue: allLoans.filter(
            loan => isOverdue(loan)
        ).length

    };

}

// =====================================
// สถานะการยืม
// =====================================

function getBorrowStatus(loan) {

    if (loan.returned_at) {

        return {
            label: "สิ้นสุดการยืม",
            className: "status-returned"
        };

    }

    if (isOverdue(loan)) {

        return {
            label: "เกินกำหนด",
            className: "status-overdue"
        };

    }

    return {
        label: "กำลังยืม",
        className: "status-active"
    };

}

// =====================================
// สถานะการคืน
// =====================================

function getReturnStatus(loan) {

    if (!loan.returned_at) {

        return {
            label: "ยังไม่คืน",
            className: "status-pending"
        };

    }

    const returnedLate =
        new Date(loan.returned_at).getTime() >
        new Date(loan.due_date).getTime();

    if (returnedLate) {

        return {
            label: "คืนเกินกำหนด",
            className: "status-overdue"
        };

    }

    return {
        label: "คืนแล้ว",
        className: "status-returned"
    };

}

// =====================================
// หน้าประวัติการยืม-คืน
// =====================================

function renderHistory() {

    const body =
        document.getElementById("historyBody");

    let filtered = [...allLoans];

    // กรองตามสถานะ

    if (currentFilter === "active") {

        filtered = filtered.filter(
            loan => !loan.returned_at
        );

    }

    if (currentFilter === "returned") {

        filtered = filtered.filter(
            loan => loan.returned_at
        );

    }

    if (currentFilter === "overdue") {

        filtered = filtered.filter(
            loan => isOverdue(loan)
        );

    }

    // ค้นหาชื่อหนังสือ

    if (searchKeyword) {

        filtered = filtered.filter(loan => {

            const title =
                loan.books?.title || "";

            return title.toLowerCase()
                .includes(searchKeyword);

        });

    }

    setText(
        "historyResult",
        `แสดง ${filtered.length} จาก ${allLoans.length} รายการ`
    );

    if (filtered.length === 0) {

        body.innerHTML = `

            <tr>

                <td colspan="6"
                    class="history-empty">

                    <i class="fa-solid fa-book-open"></i>

                    ไม่พบรายการยืม–คืนหนังสือ

                </td>

            </tr>

        `;

        return;

    }

    body.innerHTML = filtered.map(loan => {

        const book = loan.books || {};

        const borrowStatus =
            getBorrowStatus(loan);

        const returnStatus =
            getReturnStatus(loan);

        return `

            <tr>

                <td>

                    <div class="history-book">

                        <img
                            src="${safeCover(book.cover_url)}"
                            alt="${escapeHTML(book.title || "หนังสือ")}">

                        <div>

                            <h4>
                                ${escapeHTML(book.title || "หนังสือ")}
                            </h4>

                            <p>
                                ${escapeHTML(book.author || "")}
                            </p>

                        </div>

                    </div>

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

                    <span class="history-status ${borrowStatus.className}">

                        ${borrowStatus.label}

                    </span>

                </td>

                <td>

                    <span class="history-status ${returnStatus.className}">

                        ${returnStatus.label}

                    </span>

                </td>

            </tr>

        `;

    }).join("");

    setupImageFallback(body);

}

// =====================================
// เริ่มต้นหน้าประวัติ
// =====================================

function initHistory() {

    const stats = getStatistics();

    setText("historyTotal", stats.total);
    setText("historyActive", stats.active);
    setText("historyReturned", stats.returned);
    setText("historyOverdue", stats.overdue);

    renderHistory();

    // ปุ่มกรองสถานะ

    document.querySelectorAll(".history-filter")
        .forEach(button => {

            button.addEventListener("click", () => {

                document.querySelectorAll(
                    ".history-filter"
                ).forEach(item => {

                    item.classList.remove("active");

                });

                button.classList.add("active");

                currentFilter =
                    button.dataset.filter;

                renderHistory();

            });

        });

    // ช่องค้นหา

    document.getElementById("historySearch")
        .addEventListener("input", event => {

            searchKeyword = event.target.value
                .trim()
                .toLowerCase();

            renderHistory();

        });

}

// =====================================
// แสดงหนังสือที่กำลังยืมในโปรไฟล์
// =====================================

function renderProfileBooks() {

    const container =
        document.getElementById("profileBooks");

    const activeLoans = allLoans.filter(
        loan => !loan.returned_at
    );

    if (activeLoans.length === 0) {

        container.innerHTML = `

            <div class="profile-empty">

                <i class="fa-solid fa-book-open"></i>

                <h3>
                    ยังไม่มีหนังสือที่กำลังยืม
                </h3>

                <p>
                    มาเลือกนิทานเล่มโปรดกันเถอะ
                </p>

                <br>

                <a href="books.html"
                   class="btn btn-primary">

                    เลือกหนังสือ

                </a>

            </div>

        `;

        return;

    }

    container.innerHTML = activeLoans.map(loan => {

        const book = loan.books || {};

        const status =
            getBorrowStatus(loan);

        return `

            <article class="profile-book-row">

                <img
                    src="${safeCover(book.cover_url)}"
                    alt="${escapeHTML(book.title || "หนังสือ")}">

                <div class="profile-book-info">

                    <h3>
                        ${escapeHTML(book.title || "หนังสือ")}
                    </h3>

                    <p>
                        ${escapeHTML(book.author || "")}
                    </p>

                    <p>
                        วันที่ยืม:
                        ${formatDate(loan.borrow_date)}
                    </p>

                    <p>
                        กำหนดคืน:
                        ${formatDate(loan.due_date)}
                    </p>

                    <span class="history-status ${status.className}">

                        ${status.label}

                    </span>

                </div>

                <a href="return.html"
                   class="btn btn-primary">

                    คืนหนังสือ

                </a>

            </article>

        `;

    }).join("");

    setupImageFallback(container);

}

// =====================================
// เริ่มต้นหน้าโปรไฟล์
// =====================================

function initProfile() {

    const profile = currentProfile;

    const name =
        profile.full_name || "นักอ่าน SEVENBOOK";

    const username =
        profile.username || "-";

    setText("sidebarName", name);

    setText(
        "sidebarUsername",
        username === "-" ? "-" : `@${username}`
    );

    setText(
        "welcomeName",
        `สวัสดี ${name}`
    );

    setText("profileName", name);

    setText(
        "profileEmail",
        currentUser.email || profile.email
    );

    setText("profileUsername", username);

    setText(
        "profileRole",
        profile.role === "admin"
            ? "ผู้ดูแลระบบ"
            : "สมาชิกทั่วไป"
    );

    setText(
        "profileCreated",
        formatDate(
            profile.created_at ||
            currentUser.created_at
        )
    );

    setText(
        "profileStatus",
        profile.status === "active"
            ? "กำลังใช้งาน"
            : "ระงับการใช้งาน"
    );

    const stats = getStatistics();

    setText("profileTotal", stats.total);
    setText("profileActive", stats.active);
    setText("profileReturned", stats.returned);
    setText("profileOverdue", stats.overdue);

    renderProfileBooks();

    // ปุ่มออกจากระบบ

    document.getElementById("logoutBtn")
        .addEventListener("click", logout);

}

// =====================================
// ออกจากระบบ
// =====================================

async function logout() {

    const confirmed = confirm(
        "คุณต้องการออกจากระบบหรือไม่?"
    );

    if (!confirmed) return;

    const button =
        document.getElementById("logoutBtn");

    button.disabled = true;

    try {

        const { error } =
            await supabase.auth.signOut();

        if (error) throw error;

        location.replace("login.html");

    } catch (error) {

        showMessage(error.message);

        button.disabled = false;

    }

}

// =====================================
// เริ่มต้นการทำงาน
// =====================================

async function init() {

    loadLayout().catch(console.error);

    const allowed = await requireMember();

    if (!allowed) {

        setText("historyBody", "");
        setText("profileBooks", "");

        return;

    }

    await loadMemberLoans();

    if (page === "history") {

        initHistory();

    }

    if (page === "profile") {

        initProfile();

    }

}

init().catch(error => {

    console.error(error);

    showMessage(
        "ไม่สามารถโหลดข้อมูลได้: " +
        error.message
    );

    const historyBody =
        document.getElementById("historyBody");

    if (historyBody) {

        historyBody.innerHTML = `
            <tr>
                <td colspan="6">
                    ไม่สามารถโหลดประวัติได้
                </td>
            </tr>
        `;

    }

    setText(
        "profileBooks",
        "ไม่สามารถโหลดรายการหนังสือได้"
    );

});
