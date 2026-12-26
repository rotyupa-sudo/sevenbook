import { supabase } from "./supabase.js";

import {
    loadLayout,
    escapeHTML,
    safeCover
} from "./layout.js";

let allBooks = [];

// ==============================
// โหลดข้อมูลหนังสือจาก Supabase
// ==============================

async function fetchBooks() {

    const { data, error } =
        await supabase.rpc("get_book_catalog");

    if (error) {
        throw error;
    }

    return data || [];
}

// ==============================
// สร้างการ์ดหนังสือ
// ==============================

function createBookCard(book) {

    const available =
        book.available_quantity > 0;

    const statusClass = available
        ? "status-available"
        : "status-unavailable";

    const statusText = available
        ? "พร้อมให้ยืม"
        : "ถูกยืมหมด";

    return `

        <article class="book-card">

            <div class="book-cover">

                <a href="book-details.html?id=${encodeURIComponent(book.id)}">

                    <img
                        src="${safeCover(book.cover_url)}"
                        alt="${escapeHTML(book.title)}"
                        loading="lazy">

                </a>

                <span class="book-available">
                    ว่าง ${book.available_quantity} / ${book.total_quantity}
                </span>

            </div>

            <div class="book-info">

                <span class="book-category">
                    ${escapeHTML(book.category)}
                </span>

                <h3>
                    ${escapeHTML(book.title)}
                </h3>

                <p class="book-author">
                    ${escapeHTML(book.author)}
                </p>

                <p class="book-quantity">
                    กำลังถูกยืม ${book.borrowed_quantity} เล่ม
                </p>

                <span class="book-status ${statusClass}">
                    ${statusText}
                </span>

                <a
                    href="book-details.html?id=${encodeURIComponent(book.id)}"
                    class="btn btn-blue">

                    ดูรายละเอียด

                </a>

            </div>

        </article>

    `;
}

// ==============================
// รูปปกสำรอง
// ==============================

function handleImageErrors(container) {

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

// ==============================
// หน้ารายการหนังสือ
// ==============================

async function initBooksPage() {

    const bookList =
        document.getElementById("bookList");

    const searchInput =
        document.getElementById("searchInput");

    const categoryFilter =
        document.getElementById("categoryFilter");

    const statusFilter =
        document.getElementById("statusFilter");

    const sortFilter =
        document.getElementById("sortFilter");

    const resetFilter =
        document.getElementById("resetFilter");

    const params =
        new URLSearchParams(location.search);

    // รับคำค้นหาจากหน้าแรก

    searchInput.value = params.get("q") || "";

    const initialCategory =
        params.get("category") || "all";

    try {

        allBooks = await fetchBooks();

        // สร้างหมวดหมู่จากฐานข้อมูลจริง

        const categories = [
            ...new Set(
                allBooks.map(book => book.category)
            )
        ].sort((a, b) => a.localeCompare(b, "th"));

        categoryFilter.replaceChildren(
            new Option("ทุกหมวดหมู่", "all")
        );

        categories.forEach(category => {

            categoryFilter.add(
                new Option(category, category)
            );

        });

        categoryFilter.value =
            categories.includes(initialCategory)
                ? initialCategory
                : "all";

        // ค้นหาขณะพิมพ์

        searchInput.addEventListener(
            "input",
            filterBooks
        );

        categoryFilter.addEventListener(
            "change",
            filterBooks
        );

        statusFilter.addEventListener(
            "change",
            filterBooks
        );

        sortFilter?.addEventListener(
            "change",
            filterBooks
        );

        resetFilter.addEventListener(
            "click",
            () => {

                searchInput.value = "";

                categoryFilter.value = "all";

                statusFilter.value = "all";

                if (sortFilter) {
                    sortFilter.value = "default";
                }

                filterBooks();

            }
        );

        filterBooks();

    } catch (error) {

        console.error(error);

        document.getElementById(
            "resultCount"
        ).textContent = "โหลดข้อมูลไม่สำเร็จ";

        bookList.innerHTML = `
            <div class="error-message">

                <i class="fa-solid fa-circle-exclamation"></i>

                ไม่สามารถโหลดข้อมูลหนังสือได้

                <p>กรุณาตรวจสอบการเชื่อมต่อฐานข้อมูล</p>

            </div>
        `;
    }
}

// ==============================
// ค้นหาและกรองหนังสือ
// ==============================

function filterBooks() {

    const keyword = document
        .getElementById("searchInput")
        .value.trim().toLowerCase();

    const category = document
        .getElementById("categoryFilter")
        .value;

    const status = document
        .getElementById("statusFilter")
        .value;

    const sort = document
        .getElementById("sortFilter")
        ?.value || "default";

    let filteredBooks = allBooks.filter(book => {

        const searchableText = [
            book.title,
            book.author,
            book.category
        ].join(" ").toLowerCase();

        const matchSearch =
            searchableText.includes(keyword);

        const matchCategory =
            category === "all" ||
            book.category === category;

        let matchStatus = true;

        if (status === "available") {

            matchStatus =
                book.available_quantity > 0;

        }

        if (status === "unavailable") {

            matchStatus =
                book.available_quantity === 0;

        }

        return (
            matchSearch &&
            matchCategory &&
            matchStatus
        );

    });

    // เรียงลำดับหนังสือ

    if (sort === "az") {

        filteredBooks.sort(
            (a, b) =>
                a.title.localeCompare(b.title, "th")
        );

    }

    if (sort === "available") {

        filteredBooks.sort(
            (a, b) =>
                b.available_quantity -
                a.available_quantity
        );

    }

    if (sort === "popular") {

        filteredBooks.sort(
            (a, b) =>
                b.borrowed_quantity -
                a.borrowed_quantity
        );

    }

    document.getElementById(
        "resultCount"
    ).textContent =
        `พบหนังสือ ${filteredBooks.length} เรื่อง`;

    renderBooks(filteredBooks);

    // บันทึกคำค้นและตัวกรองใน URL

    const params = new URLSearchParams();

    if (keyword) {
        params.set("q", keyword);
    }

    if (category !== "all") {
        params.set("category", category);
    }

    const query = params.toString();

    history.replaceState(
        null,
        "",
        location.pathname +
        (query ? `?${query}` : "")
    );
}

// ==============================
// แสดงรายการหนังสือ
// ==============================

function renderBooks(books) {

    const bookList =
        document.getElementById("bookList");

    if (books.length === 0) {

        bookList.innerHTML = `

            <div class="empty-message">

                <i class="fa-solid fa-book-open"></i>

                <h3>ไม่พบหนังสือที่ค้นหา</h3>

                <p>
                    ลองเปลี่ยนคำค้นหา
                    หรือล้างตัวกรอง
                </p>

            </div>

        `;

        return;
    }

    bookList.innerHTML = books
        .map(createBookCard)
        .join("");

    handleImageErrors(bookList);
}

// ==============================
// หน้ารายละเอียดหนังสือ
// ==============================

async function initDetailsPage() {

    const detailContainer =
        document.getElementById("bookDetails");

    const params =
        new URLSearchParams(location.search);

    const bookId = params.get("id");

    if (!bookId || !/^\d+$/.test(bookId)) {

        detailContainer.innerHTML = `

            <div class="empty-message">

                <h3>ไม่พบรหัสหนังสือ</h3>

                <a href="books.html"
                   class="btn btn-blue">

                    ดูหนังสือทั้งหมด

                </a>

            </div>

        `;

        return;
    }

    try {

        allBooks = await fetchBooks();

        const book = allBooks.find(
            item => String(item.id) === bookId
        );

        if (!book) {

            detailContainer.innerHTML = `
                <div class="empty-message">
                    ไม่พบหนังสือในระบบ
                </div>
            `;

            return;
        }

        document.title =
            `${book.title} | SEVENBOOK`;

        const available =
            book.available_quantity > 0;

        detailContainer.innerHTML = `

            <div class="detail-layout">

                <!-- รูปปกหนังสือ -->

                <div class="detail-cover">

                    <!-- หมวดหมู่มุมซ้ายบน -->

                    <span class="detail-category">
                        ${escapeHTML(book.category)}
                    </span>

                    <img
                        src="${safeCover(book.cover_url)}"
                        alt="${escapeHTML(book.title)}">

                    <!-- จำนวนหนังสือมุมขวาล่าง -->

                    <span class="detail-total-badge">

                        ว่าง ${book.available_quantity} / ${book.total_quantity}

                    </span>

                </div>

                <!-- ข้อมูลหนังสือ -->

                <div class="detail-info">

                    <h1>
                        ${escapeHTML(book.title)}
                    </h1>

                    <p class="detail-author">

                        ผู้แต่ง:
                        ${escapeHTML(book.author)}

                    </p>

                    <div class="detail-description">

                        <h3>รายละเอียดหนังสือ</h3>

                        <p>
                            ${escapeHTML(
                                book.description ||
                                "ยังไม่มีรายละเอียดหนังสือ"
                            )}
                        </p>

                    </div>

                    <!-- กล่องจำนวนหนังสือ -->

                    <div class="detail-stock-box">

                        <div class="stock-available ${
                            available
                                ? ""
                                : "stock-unavailable"
                        }">

                            <div class="stock-label">

                                <i class="fa-regular ${
                                    available
                                        ? "fa-circle-check"
                                        : "fa-circle-xmark"
                                }"></i>

                                <span>

                                    ${
                                        available
                                            ? "พร้อมให้ยืม"
                                            : "ถูกยืมหมด"
                                    }

                                </span>

                            </div>

                            <strong>

                                ${book.available_quantity} เล่ม

                            </strong>

                        </div>

                        <!-- จำนวนกำลังถูกยืม -->

                        <div class="stock-summary">

                            <span class="stock-borrowed">

                                กำลังถูกยืม ${book.borrowed_quantity} เล่ม

                            </span>

                        </div>

                    </div>

                    <!-- ปุ่มยืมหนังสือ -->

                    <div class="detail-actions">

                        <button
                            type="button"
                            id="borrowBtn"
                            class="btn btn-primary"
                            ${available ? "" : "disabled"}>

                            <i class="fa-solid fa-book-open"></i>

                            ${
                                available
                                    ? "ยืมหนังสือ"
                                    : "หนังสือถูกยืมหมด"
                            }

                            
                        </button>

                        <a href="books.html" class="detail-back-btn">

    <i class="fa-solid fa-arrow-left"></i>

    เลือกหนังสือเพิ่มเติม

</a>
                    </div>

                </div>

            </div>

        `;

        handleImageErrors(detailContainer);

        // ตรวจสอบสมาชิกก่อนยืม

        document.getElementById("borrowBtn")
            .addEventListener("click", async () => {

                const { data: { user }, error } =
                    await supabase.auth.getUser();

                const nextPage =
                    `borrow.html?id=${encodeURIComponent(book.id)}`;

                if (error || !user) {

                    alert(
                        "กรุณาเข้าสู่ระบบก่อนยืมหนังสือ"
                    );

                    location.href =
                        "login.html?next=" +
                        encodeURIComponent(nextPage);

                    return;
                }

                location.href = nextPage;

            });

        renderRelatedBooks(book);

    } catch (error) {

        console.error(error);

        detailContainer.innerHTML = `

            <div class="error-message">

                ไม่สามารถโหลดรายละเอียดหนังสือได้

            </div>

        `;
    }
}

// ==============================
// หนังสือที่เกี่ยวข้อง
// ==============================

function renderRelatedBooks(currentBook) {

    const related = allBooks.filter(book =>

        book.category === currentBook.category &&

        String(book.id) !== String(currentBook.id)

    ).slice(0, 4);

    if (related.length === 0) return;

    const relatedSection =
        document.getElementById("relatedSection");

    const relatedBooks =
        document.getElementById("relatedBooks");

    relatedSection.hidden = false;

    relatedBooks.innerHTML = related
        .map(createBookCard)
        .join("");

    handleImageErrors(relatedBooks);
}

// ==============================
// เริ่มต้นทำงาน
// ==============================

loadLayout().catch(console.error);

const page = document.body.dataset.page;

if (page === "books") {

    initBooksPage();

} else if (page === "details") {

    initDetailsPage();

}