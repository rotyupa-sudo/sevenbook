
import { supabase } from "./supabase.js";
import { escapeHTML } from "./layout.js";

let members = [];
let selectedMemberId = null;

// =====================================
// Element
// =====================================

const $ = id => document.getElementById(id);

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

// =====================================
// จัดรูปแบบวันที่
// =====================================

function formatDate(date) {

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

        setTimeout(() => {

            location.replace("../index.html");

        }, 2000);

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
// โหลดรายชื่อสมาชิก
// =====================================

async function loadMembers() {

    const button = $("refreshMembers");

    button.disabled = true;

    showMessage("กำลังโหลดข้อมูลสมาชิก...");

    try {

        const { data, error } =
            await supabase.rpc(
                "get_admin_members"
            );

        if (error) throw error;

        members = Array.isArray(data)
            ? data
            : [];

        renderStats();

        renderMembers();

        $("membersContent").hidden = false;

        hideMessage();

        return true;

    } catch (error) {

        console.error(error);

        showMessage(
            "ไม่สามารถโหลดข้อมูลสมาชิกได้: " +
            error.message,
            "error"
        );

        return false;

    } finally {

        button.disabled = false;

    }

}

// =====================================
// สถิติสมาชิก
// =====================================

function renderStats() {

    $("memberTotal").textContent =
        members.length;

    $("memberActive").textContent =
        members.filter(
            member => member.status === "active"
        ).length;

    $("memberSuspended").textContent =
        members.filter(
            member => member.status === "suspended"
        ).length;

}

// =====================================
// แสดงสถานะสมาชิก
// =====================================

function getMemberStatus(status) {

    if (status === "active") {

        return `
            <span class="admin-status member-status-active">
                เปิดใช้งาน
            </span>
        `;

    }

    if (status === "suspended") {

        return `
            <span class="admin-status member-status-suspended">
                ระงับบัญชี
            </span>
        `;

    }

    return `
        <span class="admin-status member-status-unknown">
            ไม่ทราบสถานะ
        </span>
    `;

}

// =====================================
// แสดงสถานะการยืมหนังสือ
// =====================================

function getLoanStatus(status) {

    if (status === "returned") {

        return `
            <span class="admin-status status-returned">
                คืนแล้ว
            </span>
        `;

    }

    if (status === "overdue") {

        return `
            <span class="admin-status status-overdue">
                เกินกำหนด
            </span>
        `;

    }

    return `
        <span class="admin-status status-active">
            กำลังยืม
        </span>
    `;

}

// =====================================
// ค้นหาและกรองสมาชิก
// =====================================

function getFilteredMembers() {

    const keyword =
        $("memberSearch")
            .value
            .trim()
            .toLowerCase();

    const status =
        $("memberFilter").value;

    return members.filter(member => {

        const searchable = [

            member.full_name,
            member.username,
            member.email

        ]
        .map(value =>
            String(value || "").toLowerCase()
        )
        .join(" ");

        const matchSearch =
            searchable.includes(keyword);

        const matchStatus =
            status === "all" ||
            member.status === status;

        return matchSearch && matchStatus;

    });

}

// =====================================
// แสดงตารางสมาชิก
// =====================================

function renderMembers() {

    const filtered =
        getFilteredMembers();

    $("memberResult").textContent =
        `พบสมาชิก ${filtered.length} รายการ`;

    const tbody = $("membersBody");

    if (!filtered.length) {

        tbody.innerHTML = `

            <tr>

                <td colspan="7"
                    class="member-empty">

                    <i class="fa-solid fa-users"></i>

                    ไม่พบข้อมูลสมาชิก

                </td>

            </tr>

        `;

        return;

    }

    tbody.innerHTML = filtered.map(
        (member, index) => {

            const id =
                escapeHTML(String(member.id));

            const isActive =
                member.status === "active";

            const isSuspended =
                member.status === "suspended";

            const nextStatus =
                isActive
                    ? "suspended"
                    : "active";

            const actionClass =
                isActive
                    ? "action-suspend"
                    : "action-activate";

            const actionIcon =
                isActive
                    ? "fa-user-lock"
                    : "fa-user-check";

            const actionTitle =
                isActive
                    ? "ระงับบัญชี"
                    : "เปิดใช้งานบัญชี";

            return `

                <tr>

                    <td>${index + 1}</td>

                    <td>

                        <div class="member-name-cell">

                            <div class="member-avatar">

                                <i class="fa-solid fa-user"></i>

                            </div>

                            <strong>

                                ${escapeHTML(
                                    member.full_name || "-"
                                )}

                            </strong>

                        </div>

                    </td>

                    <td>

                        ${escapeHTML(
                            member.username || "-"
                        )}

                    </td>

                    <td>

                        ${escapeHTML(
                            member.email || "-"
                        )}

                    </td>

                    <td>

                        ${Number(
                            member.active_loans || 0
                        )} เล่ม

                    </td>

                    <td>

                        ${getMemberStatus(
                            member.status
                        )}

                    </td>

                    <td>

                        <div class="member-actions">

                            <button
                                class="member-action-btn action-view"
                                data-action="view"
                                data-id="${id}"
                                title="ดูรายละเอียด"
                                aria-label="ดูรายละเอียดสมาชิก">

                                <i class="fa-solid fa-eye"></i>

                            </button>

                            ${
                                isActive || isSuspended
                                ? `
                                    <button
                                        class="member-action-btn ${actionClass}"
                                        data-action="status"
                                        data-id="${id}"
                                        data-status="${nextStatus}"
                                        title="${actionTitle}"
                                        aria-label="${actionTitle}">

                                        <i class="fa-solid ${actionIcon}"></i>

                                    </button>
                                `
                                : ""
                            }

                        </div>

                    </td>

                </tr>

            `;

        }
    ).join("");

}

// =====================================
// ดูรายละเอียดสมาชิก
// =====================================

async function viewMember(memberId) {

    const member = members.find(
        item => String(item.id) === memberId
    );

    if (!member) return;

    selectedMemberId = memberId;

    const modal = $("memberModal");

    $("memberModalContent").innerHTML = `

        <div class="member-detail-header">

            <div class="member-detail-avatar">

                <i class="fa-solid fa-user"></i>

            </div>

            <div>

                <h3>

                    ${escapeHTML(
                        member.full_name || "-"
                    )}

                </h3>

                <p>

                    ${escapeHTML(
                        member.email || "-"
                    )}

                </p>

                ${getMemberStatus(member.status)}

            </div>

        </div>

        <div class="member-detail-info">

            <div class="member-detail-item">

                <span>ชื่อผู้ใช้</span>

                <strong>

                    ${escapeHTML(
                        member.username || "-"
                    )}

                </strong>

            </div>

            <div class="member-detail-item">

                <span>ประเภทบัญชี</span>

                <strong>สมาชิกทั่วไป</strong>

            </div>

            <div class="member-detail-item">

                <span>จำนวนครั้งที่ยืมทั้งหมด</span>

                <strong>

                    ${Number(member.total_loans || 0)}
                    รายการ

                </strong>

            </div>

            <div class="member-detail-item">

                <span>กำลังยืม</span>

                <strong>

                    ${Number(member.active_loans || 0)}
                    เล่ม

                </strong>

            </div>

            <div class="member-detail-item">

                <span>คืนหนังสือแล้ว</span>

                <strong>

                    ${Number(member.returned_loans || 0)}
                    รายการ

                </strong>

            </div>

            <div class="member-detail-item">

                <span>เกินกำหนดคืน</span>

                <strong>

                    ${Number(member.overdue_loans || 0)}
                    เล่ม

                </strong>

            </div>

        </div>

        <h3 class="member-history-heading">

            ประวัติการยืม–คืนหนังสือ

        </h3>

        <div class="admin-table-wrapper">

            <table class="admin-table member-history-table">

                <thead>

                    <tr>

                        <th>ชื่อหนังสือ</th>

                        <th>วันที่ยืม</th>

                        <th>กำหนดคืน</th>

                        <th>วันที่คืนจริง</th>

                        <th>สถานะ</th>

                    </tr>

                </thead>

                <tbody id="memberHistoryBody">

                    <tr>

                        <td colspan="5"
                            class="member-empty">

                            กำลังโหลดประวัติ...

                        </td>

                    </tr>

                </tbody>

            </table>

        </div>

    `;

    if (!modal.open) {

        modal.showModal();

    }

    try {

        const { data, error } =
            await supabase.rpc(
                "get_admin_member_history",
                {
                    p_member_id: memberId
                }
            );

        if (error) throw error;

        if (
            selectedMemberId !== memberId ||
            !modal.open
        ) return;

        renderMemberHistory(
            Array.isArray(data) ? data : []
        );

    } catch (error) {

        console.error(error);

        if (
            selectedMemberId !== memberId ||
            !modal.open
        ) return;

        const tbody =
            $("memberHistoryBody");

        if (tbody) {

            tbody.innerHTML = `

                <tr>

                    <td colspan="5"
                        class="member-empty">

                        ไม่สามารถโหลดประวัติได้

                    </td>

                </tr>

            `;

        }

    }

}

// =====================================
// แสดงประวัติการยืมคืน
// =====================================

function renderMemberHistory(history) {

    const tbody =
        $("memberHistoryBody");

    if (!tbody) return;

    if (!history.length) {

        tbody.innerHTML = `

            <tr>

                <td colspan="5"
                    class="member-empty">

                    ยังไม่มีประวัติการยืม–คืน

                </td>

            </tr>

        `;

        return;

    }

    tbody.innerHTML = history.map(
        loan => `

            <tr>

                <td>

                    ${escapeHTML(
                        loan.title || "-"
                    )}

                </td>

                <td>

                    ${formatDate(loan.borrow_date)}

                </td>

                <td>

                    ${formatDate(loan.due_date)}

                </td>

                <td>

                    ${formatDate(loan.returned_at)}

                </td>

                <td>

                    ${getLoanStatus(loan.loan_status)}

                </td>

            </tr>

        `
    ).join("");

}

// =====================================
// เปลี่ยนสถานะสมาชิก
// =====================================

async function updateMemberStatus(
    memberId,
    status,
    button
) {

    const member = members.find(
        item => String(item.id) === memberId
    );

    if (!member) return;

    if (!["active", "suspended"].includes(status)) {
        return;
    }

    const action =
        status === "suspended"
            ? "ระงับบัญชี"
            : "เปิดใช้งานบัญชี";

    let message =
        `คุณต้องการ${action}ของ ` +
        `${member.full_name || member.username} หรือไม่?`;

    if (
        status === "suspended" &&
        Number(member.active_loans) > 0
    ) {

        message +=
            "\n\nสมาชิกยังมีหนังสือที่ไม่ได้คืน " +
            member.active_loans +
            " เล่ม การระงับบัญชีอาจทำให้สมาชิกคืนหนังสือผ่านเว็บไซต์ไม่ได้";

    }

    if (!confirm(message)) return;

    button.disabled = true;

    try {

        const { error } =
            await supabase.rpc(
                "admin_update_member_status",
                {
                    p_member_id: memberId,
                    p_status: status
                }
            );

        if (error) throw error;

        const refreshed = await loadMembers();

        if (refreshed) {

            showMessage(
                `${action}สำเร็จ`,
                "success"
            );

        } else {

            showMessage(
                `${action}สำเร็จ แต่ไม่สามารถรีเฟรชข้อมูลได้`,
                "error"
            );

        }

    } catch (error) {

        console.error(error);

        showMessage(
            "ไม่สามารถเปลี่ยนสถานะได้: " +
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

    $("memberSearch").addEventListener(
        "input",
        renderMembers
    );

    $("memberFilter").addEventListener(
        "change",
        renderMembers
    );

    $("refreshMembers").addEventListener(
        "click",
        loadMembers
    );

    $("membersBody").addEventListener(
        "click",
        async event => {

            const button =
                event.target.closest(
                    "button[data-action]"
                );

            if (!button) return;

            const {
                action,
                id,
                status
            } = button.dataset;

            if (action === "view") {

                await viewMember(id);

            }

            if (action === "status") {

                await updateMemberStatus(
                    id,
                    status,
                    button
                );

            }

        }
    );

    $("closeMemberModal").addEventListener(
        "click",
        () => {

            $("memberModal").close();

        }
    );

    $("memberModal").addEventListener(
        "close",
        () => {

            selectedMemberId = null;

        }
    );

    $("memberModal").addEventListener(
        "click",
        event => {

            if (event.target === $("memberModal")) {

                const rect =
                    $("memberModal").getBoundingClientRect();

                if (
                    event.clientX < rect.left ||
                    event.clientX > rect.right ||
                    event.clientY < rect.top ||
                    event.clientY > rect.bottom
                ) {

                    $("memberModal").close();

                }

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

    document.addEventListener("click", event => {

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

    });

}

// =====================================
// ออกจากระบบ
// =====================================

function setupLogout() {

    $("adminLogout").addEventListener(
        "click",
        async () => {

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
// เริ่มต้นการทำงาน
// =====================================

async function init() {

    setupSidebar();

    setupLogout();

    const admin = await requireAdmin();

    if (!admin) return;

    setupEvents();

    await loadMembers();

}

init().catch(error => {

    console.error(error);

    showMessage(
        "เกิดข้อผิดพลาดในการเชื่อมต่อระบบ",
        "error"
    );

});
