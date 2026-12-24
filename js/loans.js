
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

    return new Date(date).toLocaleDateString(
        "th-TH",
        {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "Asia/Bangkok"
        }
    );

}

// วันที่แบบย่อสำหรับตาราง

function formatShortDate(date) {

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

            throw new Error(
                "ไม่พบหนังสือในระบบ"
            );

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

        const minDate =
            toDateInputValue(today);

        const canBorrow =
            book.available_quantity > 0
            && !existing;

        content.innerHTML = `

            <div class="borrow-card">

                <div class="borrow-book">

                    <div class="borrow-cover">

                        <img
                            src="${safeCover(book.cover_url)}"
                            alt="${escapeHTML(book.title)}">

                    </div>

                    <div class="borrow-info">

                        <span class="detail-category">

                            ${escapeHTML(book.category)}

                        </span>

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

                <!-- วันที่ยืมและกำหนดคืน -->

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

                        <p class="due-date-hint">

                            กรุณาเลือกวันที่สะดวกนำหนังสือมาคืน

                        </p>

                    </div>

                </div>

                <!-- เงื่อนไขการยืม -->

                <div class="loan-notice">

                    <h3>

                        <i class="fa-solid fa-circle-info"></i>

                        เงื่อนไขการยืมหนังสือ

                    </h3>

                    <p>

                        สมาชิกสามารถเลือกกำหนดวันคืนได้ด้วยตนเอง<br>

                        กรุณารักษาหนังสือให้อยู่ในสภาพดี<br>

                        กรุณาคืนหนังสือตามวันที่เลือก

                    </p>

                </div>

                <!-- ปุ่มยืนยันและยกเลิก -->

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
                    book.title
                );

            });

    } catch (error) {

        console.error(error);

        content.textContent =
            "ไม่สามารถโหลดข้อมูลหนังสือได้";

        showMessage(
            error.message,
            "error"
        );

    }

}

// =================================
// ยืนยันการยืมหนังสือ
// =================================

async function borrowBook(bookId, title) {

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

        document.getElementById("borrowContent")
            .innerHTML = `

            <div class="loan-success">

                <i class="fa-solid fa-circle-check"></i>

                <h2>ยืมหนังสือสำเร็จ!</h2>

                <p>

                    คุณได้ยืมหนังสือ

                    ${escapeHTML(title)}

                    เรียบร้อยแล้ว

                </p>

                <div class="success-due-date">

                    <i class="fa-solid fa-calendar-check"></i>

                    <span>

                        กำหนดวันคืนหนังสือ

                    </span>

                    <h3>

                        ${dueLabel}

                    </h3>

                    <p>

                        กรุณาคืนหนังสือตามวันที่เลือก

                    </p>

                </div>

                <div class="loan-actions">

                    <a href="books.html"
                       class="btn btn-blue">

                        เลือกหนังสือเพิ่มเติม

                    </a>

                    <a href="return.html"
                       class="btn btn-primary">

                        ดูหนังสือที่กำลังยืม

                    </a>

                </div>

            </div>

        `;

        showMessage(
            "บันทึกรายการยืมหนังสือเรียบร้อยแล้ว",
            "success"
        );

    } catch (error) {

        console.error(error);

        showMessage(
            error.message,
            "error"
        );

        input.disabled = false;

        button.disabled = false;

        button.textContent =
            "ยืนยันการยืมหนังสือ";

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

    let currentFilter =
        document.querySelector(".return-filter.active")
            ?.dataset.filter || "all";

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

        // ตรวจสอบสถานะตามวันที่ประเทศไทย

        function isOverdue(loan) {

            if (!loan.due_date) return false;

            const today =
                toDateInputValue(new Date());

            const dueDate =
                toDateInputValue(
                    new Date(loan.due_date)
                );

            return dueDate < today;

        }

        // =================================
        // แสดงตารางคืนหนังสือ
        // =================================

        function renderReturnTable() {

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

                <div class="return-table-wrapper">

                    <table class="return-table">

                        <thead>

                            <tr>

                                <th scope="col">
                                    หนังสือ
                                </th>

                                <th scope="col">
                                    วันที่ยืม
                                </th>

                                <th scope="col">
                                    กำหนดคืน
                                </th>

                                <th scope="col">
                                    สถานะ
                                </th>

                                <th scope="col">
                                    จัดการ
                                </th>

                            </tr>

                        </thead>

                        <tbody>

                            ${

                                filteredLoans.length === 0

                                ? `

                                    <tr>

                                        <td colspan="5"
                                            class="return-empty">

                                            ไม่พบรายการหนังสือ

                                        </td>

                                    </tr>

                                `

                                : filteredLoans.map(loan => {

                                    const book =
                                        loan.books || {};

                                    const overdue =
                                        isOverdue(loan);

                                    return `

                                        <tr>

                                            <!-- ข้อมูลหนังสือ -->

                                            <td>

                                                <div class="return-book">

                                                    <img
                                                        src="${safeCover(book.cover_url)}"
                                                        alt="${escapeHTML(book.title || "หนังสือ")}">

                                                    <div>

                                                        <h3>

                                                            ${escapeHTML(
                                                                book.title || "หนังสือ"
                                                            )}

                                                        </h3>

                                                        <p>

                                                            ${escapeHTML(
                                                                book.author || ""
                                                            )}

                                                        </p>

                                                    </div>

                                                </div>

                                            </td>

                                            <!-- วันที่ยืม -->

                                            <td class="return-date">

                                                ${formatShortDate(
                                                    loan.borrow_date
                                                )}

                                            </td>

                                            <!-- กำหนดคืน -->

                                            <td class="return-date">

                                                ${formatShortDate(
                                                    loan.due_date
                                                )}

                                            </td>

                                            <!-- สถานะ -->

                                            <td>

                                                <span class="loan-status ${
                                                    overdue
                                                    ? "loan-overdue"
                                                    : "loan-normal"
                                                }">

                                                    ${
                                                        overdue
                                                        ? "เกินกำหนดคืน"
                                                        : "ยังไม่เกินกำหนด"
                                                    }

                                                </span>

                                            </td>

                                            <!-- ปุ่มคืนหนังสือ -->

                                            <td>

                                                <button
                                                    type="button"
                                                    class="btn btn-primary return-btn"
                                                    data-id="${escapeHTML(
                                                        String(loan.id)
                                                    )}">

                                                    <i class="fa-solid fa-rotate-left"></i>

                                                    คืนหนังสือ

                                                </button>

                                            </td>

                                        </tr>

                                    `;

                                }).join("")

                            }

                        </tbody>

                    </table>

                </div>

                <!-- ด้านล่างตาราง -->

                <div class="return-bottom">

                    <p>

                        แสดง ${filteredLoans.length}
                        จาก ${loans.length} รายการ

                    </p>

                    <a href="books.html"
                       class="btn btn-primary">

                        <i class="fa-solid fa-book-open"></i>

                        เลือกหนังสือเพิ่มเติม

                    </a>

                </div>

            `;

            setupImageFallback(list);

            // กำหนดการทำงานให้ปุ่มคืนหนังสือ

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
        // ตัวกรองสถานะหนังสือ
        // =================================

        filters.forEach(button => {

            button.onclick = () => {

                currentFilter =
                    button.dataset.filter;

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

                renderReturnTable();

            };

        });

        // =================================
        // ค้นหาหนังสือ
        // =================================

        if (search) {

            search.oninput = () => {

                renderReturnTable();

            };

        }

        // แสดงตารางครั้งแรก

        renderReturnTable();

    } catch (error) {

        console.error(error);

        list.textContent =
            "ไม่สามารถโหลดรายการยืมได้";

        showMessage(
            error.message,
            "error"
        );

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

        // โหลดรายการใหม่หลังคืนหนังสือ

        await initReturnPage();

    } catch (error) {

        console.error(error);

        showMessage(
            error.message,
            "error"
        );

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
