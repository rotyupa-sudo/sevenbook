
import { supabase } from "./supabase.js";

// =====================================
// SEVENBOOK PROFILE AVATAR
// =====================================

const avatarImage =
    document.getElementById("profileAvatarImage");

const avatarIcon =
    document.getElementById("profileAvatarIcon");

const avatarInput =
    document.getElementById("avatarInput");

const changeAvatarBtn =
    document.getElementById("changeAvatarBtn");

const uploadAvatarBtn =
    document.getElementById("uploadAvatarBtn");

const avatarMessage =
    document.getElementById("avatarMessage");

const BUCKET_NAME = "avatars";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

let currentUser = null;

let currentAvatarPath = null;

let uploading = false;

// =====================================
// แสดงข้อความแจ้งเตือน
// =====================================

function showMessage(message, type = "info") {

    avatarMessage.textContent = message;

    avatarMessage.className =
        `profile-avatar-message ${type}`;

    avatarMessage.hidden = false;

}

// =====================================
// แสดงรูปโปรไฟล์
// =====================================

function displayAvatar(path) {

    if (!path) {

        avatarImage.hidden = true;

        avatarIcon.hidden = false;

        avatarImage.removeAttribute("src");

        return;

    }

    const { data } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(path);

    avatarImage.src = data.publicUrl;

    avatarImage.hidden = false;

    avatarIcon.hidden = true;

}

// =====================================
// กรณีโหลดรูปไม่สำเร็จ
// =====================================

avatarImage.addEventListener("error", () => {

    avatarImage.hidden = true;

    avatarIcon.hidden = false;

    showMessage(
        "ไม่สามารถแสดงรูปโปรไฟล์ได้",
        "error"
    );

});

// =====================================
// เปิดหน้าต่างเลือกรูป
// =====================================

function openFilePicker() {

    if (uploading || !currentUser) return;

    avatarInput.click();

}

changeAvatarBtn.addEventListener(
    "click",
    openFilePicker
);

uploadAvatarBtn.addEventListener(
    "click",
    openFilePicker
);

// =====================================
// ตรวจสอบประเภทไฟล์
// =====================================

function validateFile(file) {

    const allowedTypes = [

        "image/jpeg",

        "image/png",

        "image/webp"

    ];

    if (!allowedTypes.includes(file.type)) {

        throw new Error(
            "กรุณาเลือกไฟล์ JPG, PNG หรือ WEBP"
        );

    }

    if (file.size > MAX_FILE_SIZE) {

        throw new Error(
            "รูปโปรไฟล์ต้องมีขนาดไม่เกิน 5 MB"
        );

    }

    if (file.size === 0) {

        throw new Error(
            "ไฟล์รูปภาพไม่มีข้อมูล"
        );

    }

}

// =====================================
// อัปโหลดรูปโปรไฟล์
// =====================================

async function uploadAvatar(file) {

    if (uploading || !currentUser) return;

    let newPath = null;

    let fileUploaded = false;

    let profileSaved = false;

    try {

        validateFile(file);

        uploading = true;

        changeAvatarBtn.disabled = true;

        uploadAvatarBtn.disabled = true;

        uploadAvatarBtn.innerHTML = `

            <i class="fa-solid fa-spinner fa-spin"></i>

            กำลังอัปโหลด...

        `;

        showMessage(
            "กำลังอัปโหลดรูปโปรไฟล์..."
        );

        // กำหนดนามสกุลไฟล์

        const extensions = {

            "image/jpeg": "jpg",

            "image/png": "png",

            "image/webp": "webp"

        };

        const extension =
            extensions[file.type];

        // ตั้งชื่อไฟล์ใหม่ไม่ให้ซ้ำกัน

        const fileName =
            `${crypto.randomUUID()}.${extension}`;

        newPath =
            `${currentUser.id}/${fileName}`;

        // อัปโหลดไปยัง Supabase Storage

        const { error: uploadError } =
            await supabase.storage
                .from(BUCKET_NAME)
                .upload(newPath, file, {

                    cacheControl: "3600",

                    contentType: file.type,

                    upsert: false

                });

        if (uploadError) {

            throw uploadError;

        }

        fileUploaded = true;

        // บันทึกตำแหน่งรูปลง profiles

        const { error: updateError } =
            await supabase.rpc(
                "update_my_avatar",
                {

                    p_avatar_path: newPath

                }
            );

        if (updateError) {

            throw updateError;

        }

        profileSaved = true;

        const oldPath = currentAvatarPath;

        currentAvatarPath = newPath;

        // แสดงรูปใหม่

        displayAvatar(newPath);

        // ลบรูปเก่าของสมาชิก

        if (
            oldPath &&
            oldPath !== newPath &&
            oldPath.startsWith(
                `${currentUser.id}/`
            )
        ) {

            const { error: removeError } =
                await supabase.storage
                    .from(BUCKET_NAME)
                    .remove([oldPath]);

            if (removeError) {

                console.warn(removeError);

            }

        }

        showMessage(

            "บันทึกรูปโปรไฟล์สำเร็จ",

            "success"

        );

    } catch (error) {

        console.error(error);

        // ลบไฟล์ใหม่หากอัปโหลดสำเร็จ
        // แต่ยังบันทึกข้อมูลโปรไฟล์ไม่สำเร็จ

        if (
            newPath &&
            fileUploaded &&
            !profileSaved
        ) {

            await supabase.storage
                .from(BUCKET_NAME)
                .remove([newPath]);

        }

        showMessage(

            error.message ||
            "ไม่สามารถอัปโหลดรูปได้",

            "error"

        );

    } finally {

        uploading = false;

        changeAvatarBtn.disabled = false;

        uploadAvatarBtn.disabled = false;

        avatarInput.value = "";

        uploadAvatarBtn.innerHTML = `

            <i class="fa-solid fa-image"></i>

            เปลี่ยนรูปโปรไฟล์

        `;

    }

}

// =====================================
// เมื่อสมาชิกเลือกรูป
// =====================================

avatarInput.addEventListener(
    "change",
    async event => {

        const file = event.target.files[0];

        if (!file) return;

        await uploadAvatar(file);

    }
);

// =====================================
// โหลดรูปโปรไฟล์เดิม
// =====================================

async function initAvatar() {

    changeAvatarBtn.disabled = true;

    uploadAvatarBtn.disabled = true;

    try {

        const {

            data: { user },

            error: authError

        } = await supabase.auth.getUser();

        if (authError || !user) {

            return;

        }

        const {

            data: profile,

            error: profileError

        } = await supabase
            .from("profiles")
            .select("avatar_url, status")
            .eq("id", user.id)
            .single();

        if (profileError) {

            throw profileError;

        }

        if (profile.status !== "active") {

            return;

        }

        currentUser = user;

        currentAvatarPath =
            profile.avatar_url || null;

        displayAvatar(currentAvatarPath);

        changeAvatarBtn.disabled = false;

        uploadAvatarBtn.disabled = false;

    } catch (error) {

        console.error(error);

        showMessage(

            "ไม่สามารถโหลดรูปโปรไฟล์ได้: " +
            error.message,

            "error"

        );

    }

}

// =====================================
// เริ่มต้นระบบ
// =====================================

initAvatar();
