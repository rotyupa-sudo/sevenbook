import { supabase } from "./supabase.js";

// =====================================
// ตัวแปรหลัก
// =====================================

let books = [];
let saving = false;
let selectedCoverFile = null;
let previewURL = null;

const COVER_BUCKET = "book-covers";
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp"
};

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
// จัดการรูปปกหนังสือ
// =====================================

const FALLBACK_COVER =
    "data:image/svg+xml," +
    encodeURIComponent(`
        <svg xmlns="http://www.w3.org/2000/svg"
             width="240" height="320">
            <rect width="240" height="320"
                  rx="12" fill="#FAF8EB"/>
            <rect x="65" y="80" width="110"
                  height="140" rx="8"
                  fill="#264DC6"/>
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

function safeCover(value) {

    const path = String(value || "").trim();

    if (!path) return FALLBACK_COVER;

    try {

        const url = new URL(
            path,
            new URL("../", window.location.href)
        );

        if (url.protocol === "https:") {
            return url.href;
        }

        if (
            url.origin === window.location.origin &&
            url.protocol === "http:"
        ) {
            return url.href;
        }

    } catch (error) {
        console.error(error);
    }

    return FALLBACK_COVER;
}

function setupImageFallback(container) {

    container.querySelectorAll("img").forEach(img => {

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

function showFormError(message) {

    const box = $("bookFormMessage");

    box.textContent = message;
    box.hidden = false;

}

function hideFormError() {
    $("bookFormMessage").hidden = true;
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
        error: permissionError
    } = await supabase.rpc("is_admin");

    if (permissionError || allowed !== true) {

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
        .select("id, full_name, username, role, status")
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
// โหลดรายการหนังสือ
// =====================================

async function loadBooks() {

    showMessage("กำลังโหลดข้อมูลหนังสือ...");

    try {

        const { data, error } =
            await supabase.rpc("get_admin_books");

        if (error) throw error;

        books = Array.isArray(data) ? data : [];

        renderStats();
        renderBooks();
        renderCategories();

        $("booksContent").hidden = false;

        hideMessage();

        return true;

    } catch (error) {

        console.error(error);

        showMessage(
            "ไม่สามารถโหลดหนังสือได้: " +
            error.message,
            "error"
        );

        return false;

    }

}

// =====================================
// คำนวณสถิติหนังสือ
// =====================================

function renderStats() {

    $("totalTitles").textContent =
        books.length;

    $("totalCopies").textContent =
        books.reduce(
            (sum, book) =>
                sum + Number(book.total_quantity || 0),
            0
        );

    $("borrowedCopies").textContent =
        books.reduce(
            (sum, book) =>
                sum + Number(book.borrowed_quantity || 0),
            0
        );

    $("availableCopies").textContent =
        books.reduce(
            (sum, book) =>
                sum + Number(book.available_quantity || 0),
            0
        );

}

// =====================================
// แสดงหมวดหมู่
// =====================================

function renderCategories() {

    const categories = new Set([
        "นิทานอีสป",
        "นิทานคลาสสิก",
        "นิทานสำหรับเด็ก",
        "นิทานสอนใจ"
    ]);

    books.forEach(book => {

        if (book.category) {
            categories.add(book.category);
        }

    });

    $("categoryList").replaceChildren();

    categories.forEach(category => {

        const option =
            document.createElement("option");

        option.value = category;

        $("categoryList").appendChild(option);

    });

}

// =====================================
// ค้นหาและกรองหนังสือ
// =====================================

function getFilteredBooks() {

    const keyword =
        $("bookSearch").value.trim().toLowerCase();

    const filter =
        $("bookFilter").value;

    return books.filter(book => {

        const text = [
            book.title,
            book.author,
            book.category
        ]
        .map(value =>
            String(value || "").toLowerCase()
        )
        .join(" ");

        const matchSearch =
            text.includes(keyword);

        const available =
            Number(book.available_quantity || 0);

        const borrowed =
            Number(book.borrowed_quantity || 0);

        let matchFilter = true;

        if (filter === "available") {
            matchFilter = available > 0;
        }

        if (filter === "unavailable") {
            matchFilter = available <= 0;
        }

        if (filter === "borrowed") {
            matchFilter = borrowed > 0;
        }

        return matchSearch && matchFilter;

    });

}

// =====================================
// สถานะหนังสือ
// =====================================

function getBookStatus(quantity) {

    if (Number(quantity) > 0) {

        return `
            <span class="admin-status book-status-available">
                พร้อมให้ยืม
            </span>
        `;

    }

    return `
        <span class="admin-status book-status-unavailable">
            ไม่พร้อมให้ยืม
        </span>
    `;

}

// =====================================
// แสดงรายการหนังสือ
// =====================================

function renderBooks() {

    const filtered = getFilteredBooks();

    const tbody = $("booksBody");

    $("bookResult").textContent =
        `พบหนังสือ ${filtered.length} รายการ`;

    if (!filtered.length) {

        tbody.innerHTML = `
            <tr>
                <td colspan="9" class="book-empty">
                    <i class="fa-solid fa-book"></i>
                    ไม่พบข้อมูลหนังสือ
                </td>
            </tr>
        `;

        return;

    }

    tbody.innerHTML = filtered.map(
        (book, index) => {

            const id = escapeHTML(book.id);

            const total =
                Number(book.total_quantity || 0);

            const borrowed =
                Number(book.borrowed_quantity || 0);

            const available =
                Number(book.available_quantity || 0);

            const canDelete =
                Number(book.total_loans || 0) === 0;

            return `

                <tr>

                    <td>${escapeHTML(book.id)}</td>

                    <td>
                        <img
                            class="admin-book-cover"
                            src="${escapeHTML(safeCover(book.cover_url))}"
                            alt="${escapeHTML(book.title)}"
                            loading="lazy">
                    </td>

                    <td>

                        <strong class="admin-book-title">
                            ${escapeHTML(book.title)}
                        </strong>

                        <span class="admin-book-author">
                            ${escapeHTML(book.author || "-")}
                        </span>

                    </td>

                    <td>
                        ${escapeHTML(book.category || "-")}
                    </td>

                    <td class="book-stock">
                        ${total}
                    </td>

                    <td>
                        ${borrowed}
                    </td>

                    <td class="book-stock ${
                        available > 0
                            ? "stock-available"
                            : "stock-empty"
                    }">
                        ${available}
                    </td>

                    <td>
                        ${getBookStatus(available)}
                    </td>

                    <td>

                        <div class="book-actions">

                            <button
                                class="book-action-btn book-edit-btn"
                                data-action="edit"
                                data-id="${id}"
                                title="แก้ไขหนังสือ"
                                aria-label="แก้ไขหนังสือ">

                                <i class="fa-solid fa-pen-to-square"></i>

                            </button>

                            <button
                                class="book-action-btn book-delete-btn"
                                data-action="delete"
                                data-id="${id}"
                                title="${
                                    canDelete
                                        ? "ลบหนังสือ"
                                        : "หนังสือมีประวัติการยืมคืน"
                                }"
                                aria-label="ลบหนังสือ"
                                ${canDelete ? "" : "disabled"}>

                                <i class="fa-solid fa-trash"></i>

                            </button>

                        </div>

                    </td>

                </tr>

            `;

        }
    ).join("");

    setupImageFallback(tbody);

}

// =====================================
// ล้าง URL รูปตัวอย่าง
// =====================================

function clearPreviewURL() {

    if (previewURL) {

        URL.revokeObjectURL(previewURL);

        previewURL = null;

    }

}

// =====================================
// รีเซ็ตช่องเลือกไฟล์
// =====================================

function resetCoverFile() {

    selectedCoverFile = null;

    $("bookCoverFile").value = "";

    $("coverFileName").textContent =
        $("bookCover").value
            ? "กำลังใช้รูปปกเดิม"
            : "ยังไม่ได้เลือกไฟล์";

}

// =====================================
// แสดงตัวอย่างรูปปก
// =====================================

function updateCoverPreview() {

    clearPreviewURL();

    const preview = $("coverPreview");

    preview.onerror = () => {

        preview.onerror = null;

        preview.src = FALLBACK_COVER;

    };

    if (selectedCoverFile) {

        previewURL =
            URL.createObjectURL(selectedCoverFile);

        preview.src = previewURL;

    } else {

        preview.src =
            safeCover($("bookCover").value);

    }

}

// =====================================
// ตรวจสอบไฟล์รูปภาพ
// =====================================

function validateCoverFile(file) {

    if (!file) {

        throw new Error(
            "กรุณาเลือกไฟล์รูปภาพ"
        );

    }

    if (!ALLOWED_TYPES[file.type]) {

        throw new Error(
            "รองรับเฉพาะไฟล์ JPG, PNG และ WEBP"
        );

    }

    if (file.size > MAX_FILE_SIZE) {

        throw new Error(
            "ไฟล์รูปภาพต้องมีขนาดไม่เกิน 5 MB"
        );

    }

    if (file.size === 0) {

        throw new Error(
            "ไฟล์รูปภาพไม่มีข้อมูล"
        );

    }

}

// =====================================
// เมื่อเลือกไฟล์รูปภาพ
// =====================================

function handleCoverFile(event) {

    if (saving) return;

    hideFormError();

    const file = event.target.files[0];

    if (!file) return;

    try {

        validateCoverFile(file);

        selectedCoverFile = file;

        $("coverFileName").textContent =
            file.name;

        updateCoverPreview();

    } catch (error) {

        resetCoverFile();

        updateCoverPreview();

        showFormError(error.message);

    }

}

// =====================================
// นำรูปปกออก
// =====================================

function removeCover() {

    if (saving) return;

    $("bookCover").value = "";

    resetCoverFile();

    updateCoverPreview();

    hideFormError();

}

// =====================================
// อัปโหลดรูปไปยัง Supabase Storage
// =====================================

async function uploadCover(file) {

    validateCoverFile(file);

    const extension =
        ALLOWED_TYPES[file.type];

    const fileName =
        `${crypto.randomUUID()}.${extension}`;

    const filePath =
        `covers/${fileName}`;

    const bucket =
        supabase.storage.from(COVER_BUCKET);

    const { error } = await bucket.upload(
        filePath,
        file,
        {
            cacheControl: "3600",
            contentType: file.type,
            upsert: false
        }
    );

    if (error) {

        throw new Error(
            "อัปโหลดรูปภาพไม่สำเร็จ: " +
            error.message
        );

    }

    const { data } =
        bucket.getPublicUrl(filePath);

    if (!data?.publicUrl) {

        throw new Error(
            "ไม่สามารถสร้าง URL รูปภาพได้"
        );

    }

    console.log(
        "อัปโหลดรูปภาพสำเร็จ:",
        data.publicUrl
    );

    return data.publicUrl;

}

// =====================================
// เปิดหน้าต่างเพิ่มหนังสือ
// =====================================

function openAddBook() {

    if (saving) return;

    $("bookForm").reset();

    hideFormError();

    $("bookModalTitle").textContent =
        "เพิ่มหนังสือใหม่";

    $("bookId").value = "";

    $("bookCover").value = "";

    resetCoverFile();

    $("bookAuthor").value =
        "ทีมวิชาการ Life Balance";

    $("bookCategory").value =
        "นิทานอีสป";

    $("bookQuantity").min = "0";

    $("bookQuantity").value = "3";

    $("quantityHint").textContent =
        "ระบุจำนวนหนังสือในระบบ";

    updateCoverPreview();

    $("bookModal").showModal();

}

// =====================================
// เปิดหน้าต่างแก้ไขหนังสือ
// =====================================

function openEditBook(bookId) {

    if (saving) return;

    const book = books.find(
        item => String(item.id) === bookId
    );

    if (!book) return;

    $("bookForm").reset();

    hideFormError();

    $("bookModalTitle").textContent =
        "แก้ไขข้อมูลหนังสือ";

    $("bookId").value =
        book.id;

    $("bookTitle").value =
        book.title || "";

    $("bookAuthor").value =
        book.author || "";

    $("bookCategory").value =
        book.category || "";

    $("bookDescription").value =
        book.description || "";

    $("bookCover").value =
        book.cover_url || "";

    resetCoverFile();

    $("bookQuantity").value =
        Number(book.total_quantity || 0);

    const borrowed =
        Number(book.borrowed_quantity || 0);

    $("bookQuantity").min =
        String(borrowed);

    $("quantityHint").textContent =
        `กำลังถูกยืม ${borrowed} เล่ม ` +
        `จำนวนทั้งหมดต้องไม่น้อยกว่า ${borrowed} เล่ม`;

    updateCoverPreview();

    $("bookModal").showModal();

}

// =====================================
// ปิดหน้าต่าง
// =====================================

function closeBookModal() {

    if (saving) return;

    $("bookModal").close();

    hideFormError();

}

// =====================================
// บันทึกหนังสือ
// =====================================

async function saveBook(event) {

    event.preventDefault();

    if (saving) return;

    hideFormError();

    const form = $("bookForm");

    if (!form.reportValidity()) return;

    const bookId =
        $("bookId").value.trim();

    const title =
        $("bookTitle").value.trim();

    const author =
        $("bookAuthor").value.trim();

    const category =
        $("bookCategory").value.trim();

    const description =
        $("bookDescription").value.trim();

    const quantity =
        Number($("bookQuantity").value);

    let cover =
        $("bookCover").value.trim();

    const file = selectedCoverFile;

    if (!title || !author || !category) {

        showFormError(
            "กรุณากรอกข้อมูลที่จำเป็นให้ครบถ้วน"
        );

        return;

    }

    if (
        !Number.isInteger(quantity) ||
        quantity < 0 ||
        quantity > 100000
    ) {

        showFormError(
            "กรุณาระบุจำนวนหนังสือให้ถูกต้อง"
        );

        return;

    }

    const button = $("saveBookBtn");

    saving = true;

    const controls = [
        ...form.querySelectorAll(
            "input, textarea, select, button"
        ),
        $("closeBookModal")
    ];

    const enabledControls =
        controls.filter(el => el && !el.disabled);

    enabledControls.forEach(el => {
        el.disabled = true;
    });

    button.disabled = true;

    try {

        // อัปโหลดรูปภาพก่อนบันทึกหนังสือ

        if (file) {

            button.innerHTML = `
                <i class="fa-solid fa-spinner fa-spin"></i>
                กำลังอัปโหลดรูป...
            `;

            cover = await uploadCover(file);

            $("bookCover").value = cover;

            resetCoverFile();

            $("coverFileName").textContent =
                "อัปโหลดรูปภาพสำเร็จ";

            updateCoverPreview();

        }

        // บันทึกข้อมูลหนังสือลงฐานข้อมูล

        button.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin"></i>
            กำลังบันทึก...
        `;

        const { error } =
            await supabase.rpc(
                "admin_save_book",
                {
                    p_book_id: bookId || null,
                    p_title: title,
                    p_author: author,
                    p_category: category,
                    p_description: description,
                    p_cover_url: cover,
                    p_total_quantity: quantity
                }
            );

        if (error) throw error;

        $("bookModal").close();

        const refreshed = await loadBooks();

        const message = bookId
            ? "แก้ไขข้อมูลหนังสือสำเร็จ"
            : "เพิ่มหนังสือใหม่สำเร็จ";

        showMessage(
            refreshed
                ? message
                : message + " แต่ไม่สามารถรีเฟรชข้อมูลได้",
            refreshed ? "success" : "error"
        );

    } catch (error) {

        console.error(error);

        showFormError(
            "ไม่สามารถบันทึกหนังสือได้: " +
            error.message
        );

    } finally {

        saving = false;

        enabledControls.forEach(el => {
            el.disabled = false;
        });

        button.disabled = false;

        button.innerHTML = `
            <i class="fa-solid fa-floppy-disk"></i>
            บันทึกหนังสือ
        `;

    }

}

// =====================================
// ลบหนังสือ
// =====================================

async function deleteBook(bookId, button) {

    if (saving) return;

    const book = books.find(
        item => String(item.id) === bookId
    );

    if (!book) return;

    if (Number(book.total_loans || 0) > 0) {

        showMessage(
            "ไม่สามารถลบหนังสือที่มีประวัติการยืมคืนได้",
            "error"
        );

        return;

    }

    const confirmed = confirm(
        `คุณต้องการลบหนังสือ "${book.title}" หรือไม่?\n\n` +
        "ข้อมูลที่ลบแล้วไม่สามารถเรียกคืนผ่านหน้านี้ได้"
    );

    if (!confirmed) return;

    button.disabled = true;

    try {

        const { error } =
            await supabase.rpc(
                "admin_delete_book",
                {
                    p_book_id: bookId
                }
            );

        if (error) throw error;

        const refreshed = await loadBooks();

        showMessage(
            refreshed
                ? "ลบหนังสือสำเร็จ"
                : "ลบหนังสือสำเร็จ แต่ไม่สามารถรีเฟรชข้อมูลได้",
            refreshed ? "success" : "error"
        );

    } catch (error) {

        console.error(error);

        showMessage(
            "ไม่สามารถลบหนังสือได้: " +
            error.message,
            "error"
        );

    } finally {

        button.disabled = false;

    }

}

// =====================================
// Event Listeners
// =====================================

function setupEvents() {

    $("bookSearch").addEventListener(
        "input",
        renderBooks
    );

    $("bookFilter").addEventListener(
        "change",
        renderBooks
    );

    $("addBookBtn").addEventListener(
        "click",
        openAddBook
    );

    $("closeBookModal").addEventListener(
        "click",
        closeBookModal
    );

    $("cancelBookForm").addEventListener(
        "click",
        closeBookModal
    );

    $("bookCoverFile").addEventListener(
        "change",
        handleCoverFile
    );

    $("removeCoverBtn").addEventListener(
        "click",
        removeCover
    );

    $("bookForm").addEventListener(
        "submit",
        saveBook
    );

    $("bookModal").addEventListener(
        "cancel",
        event => {

            if (saving) {
                event.preventDefault();
            }

        }
    );

    $("bookModal").addEventListener(
        "close",
        () => {

            clearPreviewURL();

            resetCoverFile();

        }
    );

    $("booksBody").addEventListener(
        "click",
        async event => {

            const button =
                event.target.closest(
                    "button[data-action]"
                );

            if (
                !button ||
                button.disabled ||
                saving
            ) return;

            const { action, id } =
                button.dataset;

            if (action === "edit") {

                openEditBook(id);

            }

            if (action === "delete") {

                await deleteBook(id, button);

            }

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

            if (saving) return;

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

    await loadBooks();

}

init().catch(error => {

    console.error(error);

    showMessage(
        "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ: " +
        error.message,
        "error"
    );

});