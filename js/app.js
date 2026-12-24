
import { supabase } from "./supabase.js";

// ป้องกันการแทรก HTML
function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]
    );
}

// ตรวจสอบ URL รูปภาพ
function safeCover(value) {
    try {
        const url = new URL(
            value || "images/covers/01.jpg",
            document.baseURI
        );

        if (
            url.origin === location.origin ||
            url.protocol === "https:"
        ) {
            return escapeHTML(url.href);
        }
    } catch (error) {
        console.error(error);
    }

    return "";
}

// โหลดข้อมูลหน้าแรก
async function loadHome() {

    const featured = document.getElementById(
        "featuredBooks"
    );

    if (!featured) return;

    const { data, error } =
        await supabase.rpc("get_book_catalog");

    if (error) {

        console.error(error);

        featured.textContent =
            "ไม่สามารถโหลดข้อมูลหนังสือได้ กรุณาลองใหม่";

        return;
    }

    const books = data || [];

    // จำนวนหนังสือทั้งหมด
    const total = books.reduce(
        (sum, book) =>
            sum + Number(book.total_quantity || 0),
        0
    );

    // จำนวนหนังสือที่กำลังถูกยืม
    const borrowed = books.reduce(
        (sum, book) =>
            sum + Number(book.borrowed_quantity || 0),
        0
    );

    // จำนวนหนังสือที่ว่าง
    const available = books.reduce(
        (sum, book) =>
            sum + Number(book.available_quantity || 0),
        0
    );

    const totalElement =
        document.getElementById("totalBooks");

    const borrowedElement =
        document.getElementById("borrowedBooks");

    const availableElement =
        document.getElementById("availableBooks");

    if (totalElement) {
        totalElement.textContent = total;
    }

    if (borrowedElement) {
        borrowedElement.textContent = borrowed;
    }

    if (availableElement) {
        availableElement.textContent = available;
    }

    // แสดงหนังสือแนะนำ 8 เรื่องแรก
    const recommended = books.slice(0, 8);

    if (recommended.length === 0) {

        featured.textContent =
            "ยังไม่มีหนังสือในระบบ";

        return;
    }

    featured.innerHTML = recommended
        .map(book => createBookCard(book))
        .join("");

    // กรณีไม่มีรูปปก
    featured.querySelectorAll("img")
        .forEach(img => {

            const showFallback = () => {

                img.hidden = true;
                img.style.display = "none";

                const fallback = img
                    .closest(".book-cover")
                    .querySelector(".cover-fallback");

                if (fallback) {
                    fallback.hidden = false;
                }
            };

            img.addEventListener(
                "error",
                showFallback
            );

            if (img.complete && !img.naturalWidth) {
                showFallback();
            }
        });
}


// ==================================
// สร้างการ์ดหนังสือ
// ==================================

function createBookCard(book) {

    const availableQuantity =
        Number(book.available_quantity || 0);

    const totalQuantity =
        Number(book.total_quantity || 0);

    const borrowedQuantity =
        Number(book.borrowed_quantity || 0);

    const available = availableQuantity > 0;

    const statusClass = available
        ? "status-available"
        : "status-unavailable";

    const statusText = available
        ? "พร้อมให้ยืม"
        : "ถูกยืมหมด";

    return `
        <article class="book-card">

            <div class="book-cover">

                <!-- ประเภทนิทาน มุมซ้ายบน -->

                <span class="book-category">
                    ${escapeHTML(book.category)}
                </span>

                <!-- รูปปกหนังสือ -->

                <img
                    src="${safeCover(book.cover_url)}"
                    alt="${escapeHTML(book.title)}"
                    loading="lazy"
                >

                <div class="cover-fallback" hidden>
                    📖
                </div>


                <span class="book-available">
                    ว่าง ${availableQuantity}
                    / ${totalQuantity}
                </span>

            </div>

            <div class="book-info">

                <h3>
                    ${escapeHTML(book.title)}
                </h3>

                <p class="book-quantity">
                    กำลังถูกยืม
                    ${borrowedQuantity} เล่ม
                </p>

                <span class="book-status ${statusClass}">
                    ${statusText}
                </span>

                <a
                    href="book-details.html?id=${encodeURIComponent(book.id)}"
                    class="btn btn-blue"
                >
                    ดูรายละเอียด
                </a>

            </div>

        </article>
    `;
}


// ==================================
// ตรวจสอบการเข้าสู่ระบบ
// ==================================

async function updateNavigation() {

    const navAuth =
        document.getElementById("navAuth");

    if (!navAuth) return;

    const { data: { user }, error } =
        await supabase.auth.getUser();

    if (error || !user) return;

    const { data: profile } = await supabase
        .from("profiles")
        .select("full_name, role, status")
        .eq("id", user.id)
        .maybeSingle();

    navAuth.innerHTML = `
        ${
            profile?.role === "admin" &&
            profile?.status === "active"
            ? `
                <a href="admin/dashboard.html"
                   class="btn btn-yellow">
                    Admin
                </a>
              `
            : ""
        }

        <a href="profile.html"
           class="btn btn-outline">

            <i class="fa-solid fa-user"></i>

            ${escapeHTML(
                profile?.full_name || "โปรไฟล์"
            )}

        </a>

        <button id="logoutBtn"
                class="btn btn-yellow">
            ออกจากระบบ
        </button>
    `;

    document.getElementById("logoutBtn")
        .addEventListener("click", async () => {

            const { error } =
                await supabase.auth.signOut();

            if (error) {
                alert("ไม่สามารถออกจากระบบได้");
                return;
            }

            window.location.href = "index.html";
        });
}


// เริ่มต้นทำงาน
loadHome();
updateNavigation();
