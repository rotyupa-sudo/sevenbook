
import { supabase } from "./supabase.js";
import { loadLayout } from "./layout.js";

const page = document.body.dataset.page;

// ==============================
// แสดงข้อความแจ้งเตือน
// ==============================

function showMessage(message, type = "info") {

    const box =
        document.getElementById("authMessage");

    box.textContent = message;

    box.className = `auth-message ${type}`;

    box.hidden = false;
}

// ==============================
// แปลข้อความ Error เป็นภาษาไทย
// ==============================

function translateError(error) {

    const message =
        String(error?.message || "").toLowerCase();

    const code = error?.code || "";

    if (
        code === "invalid_credentials" ||
        message.includes("invalid login credentials")
    ) {
        return "อีเมลหรือรหัสผ่านไม่ถูกต้อง";
    }

    if (
        code === "email_not_confirmed" ||
        message.includes("email not confirmed")
    ) {
        return "กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ";
    }

    if (
        code === "user_already_exists" ||
        message.includes("already registered")
    ) {
        return "อีเมลนี้ถูกใช้งานแล้ว";
    }

    if (
        code === "weak_password" ||
        message.includes("password should")
    ) {
        return "รหัสผ่านไม่ตรงตามเงื่อนไขความปลอดภัย";
    }

    if (
        code === "over_email_send_rate_limit" ||
        message.includes("rate limit")
    ) {
        return "ส่งคำขอบ่อยเกินไป กรุณารอสักครู่";
    }

    if (
        message.includes("database error saving new user")
    ) {
        return "ไม่สามารถบันทึกสมาชิกได้ ชื่อผู้ใช้อาจซ้ำ หรือฐานข้อมูลมีข้อผิดพลาด";
    }

    return "เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง";
}

// ==============================
// ป้องกันการ Redirect ไปเว็บอื่น
// ==============================

function getSafeNextPage() {

    const params =
        new URLSearchParams(location.search);

    const next = params.get("next");

    if (!next) return null;

    const allowedPages = [
        "index.html",
        "books.html",
        "book-details.html",
        "borrow.html",
        "return.html",
        "history.html",
        "profile.html"
    ];

    try {

        const base = new URL("./", location.href);

        const url = new URL(next, base);

        if (url.origin !== location.origin) {
            return null;
        }

        const filename =
            url.pathname.split("/").pop();

        if (!allowedPages.includes(filename)) {
            return null;
        }

        if (
            url.pathname !==
            new URL(filename, base).pathname
        ) {
            return null;
        }

        return filename + url.search;

    } catch {

        return null;
    }
}

// ==============================
// ส่งต่อหน้าที่เลือกไว้
// ==============================

function preserveNextPage() {

    const next = getSafeNextPage();

    if (!next) return;

    document.querySelectorAll("[data-auth-link]")
        .forEach(link => {

            const url = new URL(
                link.href,
                location.href
            );

            url.searchParams.set("next", next);

            link.href = url.href;
        });
}

// ==============================
// เปิด / ปิด การแสดงรหัสผ่าน
// ==============================

function setupPasswordToggle() {

    document.querySelectorAll(".toggle-password")
        .forEach(button => {

            button.addEventListener("click", () => {

                const input =
                    document.getElementById(
                        button.dataset.target
                    );

                const icon =
                    button.querySelector("i");

                const isPassword =
                    input.type === "password";

                input.type = isPassword
                    ? "text"
                    : "password";

                icon.className = isPassword
                    ? "fa-solid fa-eye-slash"
                    : "fa-solid fa-eye";

                button.setAttribute(
                    "aria-label",
                    isPassword
                        ? "ซ่อนรหัสผ่าน"
                        : "แสดงรหัสผ่าน"
                );
            });
        });
}

// ==============================
// ปุ่มกำลังประมวลผล
// ==============================

function setLoading(button, loading, text) {

    button.disabled = loading;

    button.textContent = loading
        ? "กำลังดำเนินการ..."
        : text;
}

// ==============================
// ตรวจสอบ Profile และสิทธิ์
// ==============================

async function redirectAfterLogin(user) {

    const { data: profile, error } =
        await supabase
            .from("profiles")
            .select("role, status")
            .eq("id", user.id)
            .single();

    if (error || !profile) {

        await supabase.auth.signOut();

        throw new Error("PROFILE_NOT_FOUND");
    }

    if (profile.status !== "active") {

        await supabase.auth.signOut();

        throw new Error("ACCOUNT_INACTIVE");
    }

    if (profile.role === "admin") {

        location.replace("admin/dashboard.html");

        return;
    }

    const next = getSafeNextPage();

    location.replace(next || "index.html");
}

// ==============================
// ระบบสมัครสมาชิก
// ==============================

function initRegister() {

    const form =
        document.getElementById("registerForm");

    const button =
        document.getElementById("registerBtn");

    form.addEventListener("submit", async event => {

        event.preventDefault();

        const fullName = document
            .getElementById("fullName")
            .value.trim();

        const username = document
            .getElementById("username")
            .value.trim().toLowerCase();

        const email = document
            .getElementById("email")
            .value.trim();

        const password = document
            .getElementById("password")
            .value;

        const confirmPassword = document
            .getElementById("confirmPassword")
            .value;

        // ตรวจสอบชื่อ

        if (fullName.length < 2) {

            showMessage(
                "กรุณากรอกชื่อ-นามสกุลให้ถูกต้อง",
                "error"
            );

            return;
        }

        // ตรวจสอบชื่อผู้ใช้

        if (
            username &&
            !/^[a-z0-9_]{3,30}$/.test(username)
        ) {

            showMessage(
                "ชื่อผู้ใช้ต้องมี 3-30 ตัว ใช้ภาษาอังกฤษ ตัวเลข หรือ _ เท่านั้น",
                "error"
            );

            return;
        }

        // ตรวจสอบรหัสผ่าน

        if (password.length < 8) {

            showMessage(
                "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
                "error"
            );

            return;
        }

        if (password !== confirmPassword) {

            showMessage(
                "รหัสผ่านทั้งสองช่องไม่ตรงกัน",
                "error"
            );

            return;
        }

        setLoading(
            button,
            true,
            "สมัครสมาชิก"
        );

        try {

            const redirectUrl =
                new URL("login.html", location.href);

            const next = getSafeNextPage();

            if (next) {

                redirectUrl.searchParams.set(
                    "next",
                    next
                );
            }

            const { data, error } =
                await supabase.auth.signUp({

                    email: email,

                    password: password,

                    options: {

                        data: {
                            full_name: fullName,
                            username: username || null
                        },

                        emailRedirectTo:
                            redirectUrl.href
                    }

                });

            if (error) throw error;

            // กรณีเปิดยืนยันอีเมล

            if (!data.session) {

                showMessage(
                    "ส่งคำขอสมัครสมาชิกแล้ว กรุณาตรวจสอบอีเมลเพื่อยืนยันบัญชี หากเคยสมัครแล้วให้ลองเข้าสู่ระบบ",
                    "success"
                );

                form.reset();

                return;
            }

            // กรณีไม่เปิดยืนยันอีเมล

            await redirectAfterLogin(data.user);

        } catch (error) {

            console.error(error);

            if (
                error.message === "PROFILE_NOT_FOUND"
            ) {

                showMessage(
                    "ไม่พบข้อมูลสมาชิก กรุณาตรวจสอบระบบฐานข้อมูล",
                    "error"
                );

            } else if (
                error.message === "ACCOUNT_INACTIVE"
            ) {

                showMessage(
                    "บัญชีนี้ไม่สามารถใช้งานได้",
                    "error"
                );

            } else {

                showMessage(
                    translateError(error),
                    "error"
                );
            }

        } finally {

            setLoading(
                button,
                false,
                "สมัครสมาชิก"
            );
        }
    });
}

// ==============================
// ระบบเข้าสู่ระบบ
// ==============================

function initLogin() {

    const form =
        document.getElementById("loginForm");

    const button =
        document.getElementById("loginBtn");

    form.addEventListener("submit", async event => {

        event.preventDefault();

        const email = document
            .getElementById("email")
            .value.trim();

        const password = document
            .getElementById("password")
            .value;

        setLoading(
            button,
            true,
            "เข้าสู่ระบบ"
        );

        try {

            const { data, error } =
                await supabase.auth.signInWithPassword({

                    email: email,

                    password: password

                });

            if (error) throw error;

            showMessage(
                "เข้าสู่ระบบสำเร็จ",
                "success"
            );

            await redirectAfterLogin(data.user);

        } catch (error) {

            console.error(error);

            if (
                error.message === "ACCOUNT_INACTIVE"
            ) {

                showMessage(
                    "บัญชีของคุณถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ",
                    "error"
                );

            } else if (
                error.message === "PROFILE_NOT_FOUND"
            ) {

                showMessage(
                    "ไม่พบข้อมูลสมาชิกในระบบ",
                    "error"
                );

            } else {

                showMessage(
                    translateError(error),
                    "error"
                );
            }

        } finally {

            setLoading(
                button,
                false,
                "เข้าสู่ระบบ"
            );
        }
    });
}

// ==============================
// ตรวจสอบ Session เดิม
// ==============================

async function checkExistingUser() {

    const { data: { user } } =
        await supabase.auth.getUser();

    if (!user) return;

    try {

        await redirectAfterLogin(user);

    } catch (error) {

        showMessage(
            "บัญชีนี้ยังไม่สามารถเข้าใช้งานได้",
            "error"
        );
    }
}

// ==============================
// เริ่มต้นทำงาน
// ==============================

loadLayout().catch(console.error);

setupPasswordToggle();

preserveNextPage();

if (page === "register") {

    initRegister();

}

if (page === "login") {

    initLogin();

}

checkExistingUser().catch(console.error);
