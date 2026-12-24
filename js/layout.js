
import { supabase } from "./supabase.js";

export function escapeHTML(value) {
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

export function safeCover(value) {
    try {
        const url = new URL(
            value || "images/placeholder.svg",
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

    return "images/placeholder.svg";
}

export async function loadLayout() {

    const currentPage =
        location.pathname.split("/").pop()
        || "index.html";

    const active = page =>
        currentPage === page ? "active" : "";

    const header =
        document.getElementById("siteHeader");

    const footer =
        document.getElementById("siteFooter");

    if (header) {

        header.innerHTML = `
            <div class="top-bar">
                ✦ เปิดโลกจินตนาการไปกับ SEVENBOOK ✦
            </div>

            <header class="header">

                <div class="container nav-container">

                    <a href="index.html" class="logo">
                        <img src="images/logo.svg"
                             alt="SEVENBOOK">
                    </a>

                    <nav class="nav-menu">

                        <a href="index.html"
                           class="${active("index.html")}">
                            หน้าแรก
                        </a>

                        <a href="books.html"
                           class="${active("books.html")}">
                            หนังสือทั้งหมด
                        </a>

                        <a href="return.html"
                           class="${active("return.html")}">
                            คืนหนังสือ
                        </a>

                        <a href="history.html"
                           class="${active("history.html")}">
                            ประวัติยืม-คืน
                        </a>

                    </nav>

                    <div class="nav-auth" id="navAuth">

                        <a href="login.html"
                           class="btn btn-outline">
                            เข้าสู่ระบบ
                        </a>

                        <a href="register.html"
                           class="btn btn-yellow">
                            สมัครสมาชิก
                        </a>

                    </div>

                </div>

            </header>
        `;
    }

    if (footer) {

        footer.innerHTML = `
            <footer class="footer">

                <div class="container footer-grid">

                    <div>
                        <img src="images/logo.svg"
                             class="footer-logo"
                             alt="SEVENBOOK">

                        <p>
                            ห้องสมุดหนังสือนิทาน
                            เพื่อส่งเสริมการอ่าน
                            และการเรียนรู้
                        </p>
                    </div>

                    <div>
                        <h3>เมนูเว็บไซต์</h3>

                        <a href="index.html">
                            หน้าแรก
                        </a>

                        <a href="books.html">
                            หนังสือทั้งหมด
                        </a>

                        <a href="return.html">
                            คืนหนังสือ
                        </a>
                    </div>

                    <div>
                        <h3>สมาชิก</h3>

                        <a href="login.html">
                            เข้าสู่ระบบ
                        </a>

                        <a href="register.html">
                            สมัครสมาชิก
                        </a>

                        <a href="profile.html">
                            โปรไฟล์ของฉัน
                        </a>

                        <a href="history.html">
                            ประวัติการยืม
                        </a>
                    </div>

                </div>

                <div class="copyright">
                    © 2026 SEVENBOOK.
                    All rights reserved.
                </div>

            </footer>
        `;
    }

    await updateNavigation();
}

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

        <button class="btn btn-yellow"
                id="logoutBtn">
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

            location.href = "index.html";
        });
}
