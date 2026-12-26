import { supabase } from "./supabase.js";

// =====================================
// SEVENBOOK PROFILE LOGOUT
// =====================================

const profileLogoutBtn =
    document.getElementById("profileLogoutBtn");

if (profileLogoutBtn) {

    profileLogoutBtn.addEventListener("click", async () => {

        const confirmed = confirm(
            "คุณต้องการออกจากระบบหรือไม่?"
        );

        if (!confirmed) return;

        profileLogoutBtn.disabled = true;

        profileLogoutBtn.innerHTML = `
            <i class="fa-solid fa-spinner fa-spin"></i>
            กำลังออกจากระบบ...
        `;

        try {

            const { error } =
                await supabase.auth.signOut();

            if (error) throw error;

            window.location.replace("login.html");

        } catch (error) {

            console.error("Logout error:", error);

            alert(
                "ไม่สามารถออกจากระบบได้: " +
                error.message
            );

            profileLogoutBtn.disabled = false;

            profileLogoutBtn.innerHTML = `
                <i class="fa-solid fa-right-from-bracket"></i>
                ออกจากระบบ
            `;

        }

    });

}