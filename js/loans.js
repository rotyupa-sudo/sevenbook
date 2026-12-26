
import { supabase } from "./supabase.js";

import {
    loadLayout,
    escapeHTML,
    safeCover
} from "./layout.js";

const page = document.body.dataset.page;

let currentUser = null;

// =================================
// แสดงข้อความแจ้งเตือน
// =================================

function showMessage(message, type = "info") {

    const box = document.getElementById("loanMessage");

    if (!box) return;

    box.textContent = message;
    box.className = `auth-message ${type}`;
    box.hidden = false;
}

// =================================
// จัดรูปแบบวันที่
// =================================

function toDateInputValue(date) {

    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Bangkok",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(date);

    const get = type =>
        parts.find(p => p.type === type).value;

    return `${get("year")}-${get("month")}-${get("day")}`;
}

function formatDate(date) {

    if (!date) return "-";

    return new Date(date).toLocaleDateString("th-TH", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "Asia/Bangkok"
    });
}

function formatShortDate(date) {

    if (!date) return "-";

    return new Date(date).toLocaleDateString("th-TH", {
        day: "numeric",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Bangkok"
    });
}

// =================================
// คำนวณจำนวนวันที่เหลือ
// =================================

function getRemainingDays(dueDate) {

    if (!dueDate) return null;

    const date = new Date(dueDate);

    if (Number.isNaN(date.getTime())) {
        return null;
    }

    const today = toDateInputValue(new Date());

    const due = toDateInputValue(date);

    return Math.round(
        (
            Date.parse(due + "T00:00:00Z") -
            Date.parse(today + "T00:00:00Z")
        ) / 86400000
    );
}

function isOverdue(loan) {

    const days = getRemainingDays(loan.due_date);

    return days !== null && days < 0;
}

// =================================
// ตรวจสอบการเข้าสู่ระบบ
// =================================

async function requireUser() {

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

        return null;
    }

    const { data: profile, error: profileError } =
        await supabase
            .from("profiles")
            .select("status")
            .eq("id", user.id)
            .single();

    if (profileError || !profile) {

        showMessage(
            "ไม่สามารถโหลดข้อมูลสมาชิกได้",
            "error"
        );

        return null;
    }

    if (profile.status !== "active") {

        showMessage(
            "บัญชีนี้ไม่สามารถใช้งานได้",
            "error"
        );

        return null;
    }

    return user;
}

// =================================
// รูปปกสำรอง
// =================================

function setupImageFallback(container) {

    container.querySelectorAll("img")
        .forEach(img => {

            const fallback = () => {

                img.removeEventListener(
                    "error",
                    fallback
                );

                img.src = "images/placeholder.svg";
            };

            img.addEventListener(
                "error",
                fallback
            );

            if (img.complete && !img.naturalWidth) {
                fallback();
            }

        });
}

// =================================
// โหลดหน้ายืมหนังสือ
// =================================

async function initBorrowPage() {

    const content =
        document.getElementById("borrowContent");

    if (!content) return;

    const params =
        new URLSearchParams(location.search);

    const bookId = params.get("id");

    if (!bookId || !/^\d+$/.test(bookId)) {

        content.innerHTML = `
            <div class="empty-message">

                <h3>กรุณาเลือกหนังสือก่อน</h3>

                <a href="books.html"
                   class="btn btn-blue">
                    เลือกหนังสือ
                </a>

            </div>
        `;

        return;
    }

    try {

        const { data: books, error } =
            await supabase.rpc("get_book_catalog");

        if (error) throw error;

        const book = books.find(
            item => String(item.id) === bookId
        );

        if (!book) {
            throw new Error("ไม่พบหนังสือในระบบ");
        }

        const { data: existing, error: loanError } =
            await supabase
                .from("loans")
                .select("id")
                .eq("user_id", currentUser.id)
                .eq("book_id", bookId)
                .is("returned_at", null)
                .maybeSingle();

        if (loanError) throw loanError;

        const today = new Date();

        const minDate = toDateInputValue(today);

        const canBorrow =
            book.available_quantity > 0 &&
            !existing;

        content.innerHTML = `

            <div class="borrow-card">

                <div class="borrow-book">

                    <div class="borrow-cover">

                        <span class="borrow-category">
                            ${escapeHTML(book.category)}
                        </span>

                        <img
                            src="${safeCover(book.cover_url)}"
                            alt="${escapeHTML(book.title)}">

                        <span class="borrow-available">
                            ว่าง ${book.available_quantity}
                            / ${book.total_quantity}
                        </span>

                    </div>

                    <div class="borrow-info">

                        <h2>
                            ${escapeHTML(book.title)}
                        </h2>

                        <p class="borrow-author">
                            ผู้แต่ง:
                            ${escapeHTML(book.author)}
                        </p>

                        <p class="borrow-description">
                            ${escapeHTML(book.description)}
                        </p>

                        <div class="quantity-panel">

                            <div class="quantity-row">
                                <span>จำนวนทั้งหมด</span>
                                <strong>
                                    ${book.total_quantity} เล่ม
                                </strong>
                            </div>

                            <div class="quantity-row">
                                <span>กำลังถูกยืม</span>
                                <strong class="borrowed-number">
                                    ${book.borrowed_quantity} เล่ม
                                </strong>
                            </div>

                            <div class="quantity-row">
                                <span>พร้อมให้ยืม</span>
                                <strong>
                                    ${book.available_quantity} เล่ม
                                </strong>
                            </div>

                        </div>

                    </div>

                </div>

                <div class="loan-date-panel">

                    <div class="loan-date-row">

                        <i class="fa-solid fa-calendar"></i>

                        <span>วันที่ยืมหนังสือ</span>

                        <strong>
                            ${formatDate(today)}
                        </strong>

                    </div>

                    <div class="due-date-field">

                        <label for="dueDateInput">

                            <i class="fa-solid fa-calendar-check"></i>

                            เลือกกำหนดวันคืนหนังสือ

                            <span class="required-star">*</span>

                        </label>

                        <input
                            type="date"
                            id="dueDateInput"
                            class="due-date-input"
                            min="${minDate}"
                            required
                            ${canBorrow ? "" : "disabled"}>

                    </div>

                </div>

                <div class="loan-notice">

                    <h3>
                        <i class="fa-solid fa-circle-info"></i>
                        เงื่อนไขการยืมหนังสือ
                    </h3>

                    <p>
                        สมาชิกสามารถเลือกกำหนดวันคืนได้ด้วยตนเอง
                        กรุณารักษาหนังสือให้อยู่ในสภาพดี
                        กรุณาคืนหนังสือตามวันที่เลือก
                    </p>

                </div>

                <div class="loan-actions">

                    <a href="book-details.html?id=${encodeURIComponent(book.id)}"
                       class="btn btn-blue">

                        ยกเลิก

                    </a>

                    <button
                        id="confirmBorrow"
                        class="btn btn-primary"
                        ${canBorrow ? "" : "disabled"}>

                        ${
                            existing
                            ? "คุณกำลังยืมหนังสือเรื่องนี้"
                            : canBorrow
                            ? "ยืนยันการยืมหนังสือ"
                            : "หนังสือถูกยืมหมด"
                        }

                    </button>

                </div>

            </div>

        `;

        setupImageFallback(content);

        document.getElementById("confirmBorrow")
            .addEventListener("click", () => {

                borrowBook(
                    book.id,
                    book.title,
                    book.cover_url
                );

            });

    } catch (error) {

        console.error(error);

        content.textContent =
            "ไม่สามารถโหลดข้อมูลหนังสือได้";

        showMessage(error.message, "error");
    }
}

// =================================
// ยืนยันการยืมหนังสือ
// =================================

async function borrowBook(bookId, title, coverUrl) {

    const button =
        document.getElementById("confirmBorrow");

    if (!button || button.disabled) return;

    const input =
        document.getElementById("dueDateInput");

    input.min = toDateInputValue(new Date());

    if (!input.value) {

        showMessage(
            "กรุณาเลือกกำหนดวันคืนหนังสือ",
            "error"
        );

        input.focus();

        return;
    }

    if (!input.reportValidity()) {

        showMessage(
            "กรุณาเลือกวันที่คืนให้ถูกต้อง ไม่สามารถเลือกวันที่ย้อนหลังได้",
            "error"
        );

        return;
    }

    const selectedDueDate = input.value;

    const dueLabel = formatDate(
        selectedDueDate + "T12:00:00+07:00"
    );

    const confirmed = confirm(
        `ยืนยันการยืมหนังสือ ${title}\n` +
        `กำหนดคืน: ${dueLabel}`
    );

    if (!confirmed) return;

    input.disabled = true;
    button.disabled = true;

    button.textContent =
        "กำลังบันทึกรายการ...";

    try {

        const { error } =
            await supabase.rpc("borrow_book", {

                p_book_id: bookId,

                p_due_date: selectedDueDate

            });

        if (error) throw error;

        const message =
            document.getElementById("loanMessage");

        if (message) {

            message.hidden = true;
            message.textContent = "";
        }

        document.getElementById("borrowContent")
            .innerHTML = `

                <div class="loan-success"
                     role="status">

                    <div class="success-icon">
                        <i class="fa-solid fa-check"></i>
                    </div>

                    <h2>ยืมหนังสือสำเร็จ!</h2>

                </div>

            `;

    } catch (error) {

        console.error(error);

        showMessage(error.message, "error");

        input.disabled = false;
        button.disabled = false;

        button.textContent =
            "ยืนยันการยืมหนังสือ";
    }
}

// =================================
// อัปเดตการ์ดสรุปจำนวนหนังสือ
// =================================

function updateReturnSummary(loans) {

    const total = loans.length;

    const overdue = loans.filter(
        loan => isOverdue(loan)
    ).length;

    const normal = total - overdue;

    const totalElement =
        document.getElementById("returnTotal");

    const normalElement =
        document.getElementById("returnNormal");

    const overdueElement =
        document.getElementById("returnOverdue");

    if (totalElement) {
        totalElement.textContent = total;
    }

    if (normalElement) {
        normalElement.textContent = normal;
    }

    if (overdueElement) {
        overdueElement.textContent = overdue;
    }
}

// =================================
// โหลดหน้าคืนหนังสือ
// =================================

async function initReturnPage() {

    const list =
        document.getElementById("returnList");

    if (!list) return;

    const filters =
        document.querySelectorAll(".return-filter");

    const search =
        document.getElementById("returnSearch");

    const statusSelect =
        document.getElementById("returnStatus");

    let currentFilter =
        statusSelect?.value ||
        document.querySelector(".return-filter.active")
            ?.dataset.filter ||
        "all";

    try {

        const { data, error } =
            await supabase
                .from("loans")
                .select(`
                    id,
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
                .is("returned_at", null)
                .order("due_date", {
                    ascending: true
                });

        if (error) throw error;

        const loans = data || [];

        updateReturnSummary(loans);

        // =================================
        // แสดงการ์ดหนังสือ
        // =================================

        function renderReturnCards() {

            const keyword =
                (search?.value || "")
                    .trim()
                    .toLowerCase();

            const filteredLoans =
                loans.filter(loan => {

                    const book = loan.books || {};

                    const overdue = isOverdue(loan);

                    const matchStatus =

                        currentFilter === "all"

                        || (
                            currentFilter === "normal"
                            && !overdue
                        )

                        || (
                            currentFilter === "overdue"
                            && overdue
                        );

                    const matchSearch =
                        `${book.title || ""} ${book.author || ""}`
                            .toLowerCase()
                            .includes(keyword);

                    return matchStatus && matchSearch;

                });

            list.innerHTML = `

                <div class="return-list-heading">

                    <h2>
                        <i class="fa-solid fa-book-bookmark"></i>
                        รายการหนังสือที่กำลังยืม
                    </h2>

                    <span>
                        ${filteredLoans.length} รายการ
                    </span>

                </div>

                <div class="return-card-grid">

                    ${
                        filteredLoans.length === 0

                        ? `

                            <div class="return-empty">

                                <div class="return-empty-icon">

                                    <i class="fa-solid fa-book-open"></i>

                                </div>

                                <h3>
                                    ${
                                        loans.length === 0
                                        ? "ไม่มีหนังสือที่กำลังยืม"
                                        : "ไม่พบรายการหนังสือ"
                                    }
                                </h3>

                                <p>
                                    ${
                                        loans.length === 0
                                        ? "เลือกหนังสือนิทานที่คุณชื่นชอบเพื่อเริ่มต้นการอ่าน"
                                        : "ลองเปลี่ยนคำค้นหาหรือตัวกรองสถานะ"
                                    }
                                </p>

                            </div>

                        `

                        : filteredLoans.map(loan => {

                            const book =
                                loan.books || {};

                            const overdue =
                                isOverdue(loan);

                            const remainingDays =
                                getRemainingDays(loan.due_date);

                            let daysText = "";

                            if (remainingDays === null) {

                                daysText =
                                    "ไม่ระบุกำหนดวันคืน";

                            } else if (remainingDays < 0) {

                                daysText =
                                    `เกินกำหนดคืน ${Math.abs(remainingDays)} วัน`;

                            } else if (remainingDays === 0) {

                                daysText =
                                    "ครบกำหนดคืนวันนี้";

                            } else {

                                daysText =
                                    `เหลือเวลาอีก ${remainingDays} วัน`;
                            }

                            return `

                                <article class="return-card">

                                    <div class="return-card-header">

                                        <span>
                                            <i class="fa-solid fa-book-bookmark"></i>
                                            หนังสือที่กำลังยืม
                                        </span>

                                        <span>
                                            SEVENBOOK
                                        </span>

                                    </div>

                                    <div class="return-card-body">

                                        <div class="return-book">

                                            <div class="return-cover">

                                                <img
                                                    src="${safeCover(book.cover_url)}"
                                                    alt="${escapeHTML(book.title || "หนังสือ")}">

                                            </div>

                                            <div class="return-book-info">

                                                <h3>
                                                    ${escapeHTML(book.title || "หนังสือ")}
                                                </h3>

                                                <p>
                                                    ${escapeHTML(book.author || "")}
                                                </p>

                                                <span class="loan-status ${
                                                    overdue
                                                    ? "loan-overdue"
                                                    : "loan-normal"
                                                }">

                                                    <i class="fa-solid ${
                                                        overdue
                                                        ? "fa-circle-exclamation"
                                                        : "fa-circle-check"
                                                    }"></i>

                                                    ${
                                                        overdue
                                                        ? "เกินกำหนดคืน"
                                                        : remainingDays === null
                                                        ? "ไม่ระบุกำหนดคืน"
                                                        : "ยังไม่เกินกำหนด"
                                                    }

                                                </span>

                                            </div>

                                        </div>

                                        <div class="return-date-grid">

                                            <div class="return-date-box">

                                                <span>
                                                    <i class="fa-solid fa-calendar"></i>
                                                    วันที่ยืมหนังสือ
                                                </span>

                                                <strong>
                                                    ${formatShortDate(loan.borrow_date)}
                                                </strong>

                                            </div>

                                            <div class="return-date-box">

                                                <span>
                                                    <i class="fa-solid fa-calendar-check"></i>
                                                    กำหนดวันคืน
                                                </span>

                                                <strong>
                                                    ${formatShortDate(loan.due_date)}
                                                </strong>

                                            </div>

                                        </div>

                                        <div class="return-days ${
                                            overdue ? "is-overdue" : ""
                                        }">

                                            <i class="fa-solid fa-clock"></i>

                                            ${daysText}

                                        </div>

                                        <div class="return-card-actions">

                                            <button
                                                type="button"
                                                class="btn btn-primary return-btn"
                                                data-id="${escapeHTML(String(loan.id))}">

                                                <i class="fa-solid fa-rotate-left"></i>

                                                คืนหนังสือ

                                            </button>

                                        </div>

                                    </div>

                                </article>

                            `;

                        }).join("")
                    }

                </div>

                <div class="return-bottom">

                    <p>
                        แสดง ${filteredLoans.length}
                        จาก ${loans.length} รายการ
                    </p>

                    <a href="books.html"
                       class="btn btn-blue">

                        <i class="fa-solid fa-book-open"></i>

                        เลือกหนังสือเพิ่มเติม

                    </a>

                </div>

            `;

            setupImageFallback(list);

            list.querySelectorAll(".return-btn")
                .forEach(button => {

                    button.onclick = () => {

                        returnBook(
                            button.dataset.id,
                            button
                        );

                    };

                });
        }

        // =================================
        // ตัวกรองสถานะ
        // =================================

        filters.forEach(button => {

            button.onclick = () => {

                currentFilter =
                    button.dataset.filter;

                if (statusSelect) {
                    statusSelect.value = currentFilter;
                }

                filters.forEach(item => {

                    const active =
                        item === button;

                    item.classList.toggle(
                        "active",
                        active
                    );

                    item.setAttribute(
                        "aria-pressed",
                        String(active)
                    );

                });

                renderReturnCards();

            };

        });

        // =================================
        // ค้นหาหนังสือ
        // =================================

        if (search) {

            search.oninput = () => {
                renderReturnCards();
            };

        }

        renderReturnCards();

    } catch (error) {

        console.error(error);

        list.textContent =
            "ไม่สามารถโหลดรายการยืมได้";

        showMessage(error.message, "error");
    }
}

// =================================
// ยืนยันการคืนหนังสือ
// =================================

async function returnBook(loanId, button) {

    if (button.disabled) return;

    const confirmed = confirm(
        "คุณต้องการยืนยันการคืนหนังสือหรือไม่?"
    );

    if (!confirmed) return;

    button.disabled = true;

    button.textContent =
        "กำลังคืนหนังสือ...";

    try {

        const { error } =
            await supabase.rpc("return_book", {

                p_loan_id: loanId

            });

        if (error) throw error;

        showMessage(
            "คืนหนังสือสำเร็จ ขอบคุณที่ใช้บริการ",
            "success"
        );

        // โหลดข้อมูลและอัปเดตจำนวนใหม่

        await initReturnPage();

    } catch (error) {

        console.error(error);

        showMessage(error.message, "error");

        button.disabled = false;

        button.innerHTML = `
            <i class="fa-solid fa-rotate-left"></i>
            คืนหนังสือ
        `;
    }
}

// =================================
// เริ่มต้นการทำงาน
// =================================

async function init() {

    loadLayout().catch(console.error);

    currentUser = await requireUser();

    if (!currentUser) return;

    if (page === "borrow") {

        await initBorrowPage();

    } else if (page === "return") {

        await initReturnPage();

    }
}

init().catch(error => {

    console.error(error);

    showMessage(
        "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ",
        "error"
    );

});
