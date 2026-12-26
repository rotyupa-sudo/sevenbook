import { supabase } from "./supabase.js";

// =====================================
// SEVENBOOK PROFILE AVATAR
// =====================================

const avatarImage =
    document.getElementById("profileAvatarImage");

const avatarIcon =
    document.getElementById("defaultAvatar");

const avatarInput =
    document.getElementById("avatarInput");

const avatarMessage =
    document.getElementById("avatarMessage");

const BUCKET_NAME = "avatars";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

let currentUser = null;
let currentAvatarPath = null;
let currentImageUrl = null;
let uploading = false;

// =====================================
// แสดงข้อความแจ้งเตือน
// =====================================

function showMessage(message, type = "info") {

    avatarMessage.textContent = message;

    avatarMessage.className =
        `avatar-message ${type}`;

    avatarMessage.hidden = false;

}

// =====================================
// อัปเดตรูปโปรไฟล์บน Navbar
// =====================================

function updateNavbarAvatar() {

    window.dispatchEvent(
        new Event("avatarUpdated")
    );

}

// =====================================
// แสดงไอคอนเริ่มต้น
// =====================================

function showDefaultAvatar() {

    if (currentImageUrl) {

        URL.revokeObjectURL(currentImageUrl);

        currentImageUrl = null;

    }

    avatarImage.hidden = true;

    avatarIcon.hidden = false;

    avatarImage.removeAttribute("src");

}

// =====================================
// แสดงรูปโปรไฟล์จากไฟล์
// =====================================

function showAvatarFile(file) {

    if (currentImageUrl) {

        URL.revokeObjectURL(currentImageUrl);

    }

    currentImageUrl = URL.createObjectURL(file);

    avatarImage.src = currentImageUrl;

    avatarImage.hidden = false;

    avatarIcon.hidden = true;

}

// =====================================
// โหลดรูปโปรไฟล์จาก Supabase Storage
// รองรับ Private Bucket
// =====================================

async function displayAvatar(path) {

    if (!path) {

        showDefaultAvatar();

        return;

    }

    const { data, error } =
        await supabase.storage
            .from(BUCKET_NAME)
            .download(path);

    if (error) {

        throw error;

    }

    showAvatarFile(data);

}

// =====================================
// กรณีโหลดรูปไม่สำเร็จ
// =====================================

avatarImage.addEventListener("error", () => {

    showDefaultAvatar();

    showMessage(
        "ไม่สามารถแสดงรูปโปรไฟล์ได้",
        "error"
    );

});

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
// ตรวจสอบว่าเป็นรูปภาพที่เปิดได้จริง
// =====================================

async function validateImage(file) {

    const imageUrl = URL.createObjectURL(file);

    try {

        const image = new Image();

        image.src = imageUrl;

        await image.decode();

    } catch {

        throw new Error(
            "ไฟล์รูปภาพไม่ถูกต้องหรือเสียหาย"
        );

    } finally {

        URL.revokeObjectURL(imageUrl);

    }

}

// =====================================
// อัปโหลดรูปโปรไฟล์
// =====================================

async function uploadAvatar(file) {

    if (uploading || !currentUser) {

        return;

    }

    let newPath = null;
    let fileUploaded = false;
    let profileSaved = false;

    uploading = true;

    avatarInput.disabled = true;

    try {

        // ตรวจสอบไฟล์

        validateFile(file);

        await validateImage(file);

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

        // ตั้งชื่อไฟล์ไม่ให้ซ้ำกัน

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

        // แสดงรูปใหม่ในหน้าโปรไฟล์ทันที

        showAvatarFile(file);

        // =====================================
        // อัปเดตรูปโปรไฟล์บน Navbar ทันที
        // =====================================

        updateNavbarAvatar();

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
            "เปลี่ยนรูปโปรไฟล์สำเร็จ",
            "success"
        );

    } catch (error) {

        console.error(
            "Avatar upload error:",
            error
        );

        // ลบไฟล์ใหม่หากบันทึกข้อมูลไม่สำเร็จ

        if (
            newPath &&
            fileUploaded &&
            !profileSaved
        ) {

            try {

                const { error: removeError } =
                    await supabase.storage
                        .from(BUCKET_NAME)
                        .remove([newPath]);

                if (removeError) {

                    console.warn(removeError);

                }

            } catch (removeError) {

                console.warn(removeError);

            }

        }

        showMessage(

            error.message ||
            "ไม่สามารถอัปโหลดรูปได้",

            "error"

        );

    } finally {

        uploading = false;

        avatarInput.disabled = false;

        avatarInput.value = "";

    }

}

// =====================================
// เมื่อสมาชิกเลือกรูป
// =====================================

avatarInput.addEventListener(
    "change",
    async event => {

        const file = event.target.files[0];

        if (!file) {

            return;

        }

        if (!currentUser) {

            showMessage(
                "กรุณาเข้าสู่ระบบก่อน",
                "error"
            );

            avatarInput.value = "";

            return;

        }

        await uploadAvatar(file);

    }
);

// =====================================
// โหลดรูปโปรไฟล์เดิม
// =====================================

async function initAvatar() {

    avatarInput.disabled = true;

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

        avatarInput.disabled = false;

        await displayAvatar(currentAvatarPath);

    } catch (error) {

        console.error(
            "Avatar load error:",
            error
        );

        showDefaultAvatar();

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