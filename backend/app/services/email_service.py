"""
Stage 4: Transactional Email Service (Resend Provider + Hashed Single-Use Tokens).

Provides:
- Configuration-guarded Resend dispatch (graceful NOT_CONFIGURED posture when keys missing).
- SHA-256 hashed single-use expiring tokens for email verification and password reset.
- Responsive HTML & plain-text TrustShare templates (XSS-escaped).
- Audited EmailDeliveryLog persistence without ever logging tokens, passwords, or API keys.
"""

from datetime import datetime, timedelta, timezone
import html
import logging
from typing import Any, Dict, Optional, Tuple
from urllib.parse import quote

from fastapi import HTTPException, status
import resend
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.security import generate_opaque_token, hash_opaque_token
from app.models.email_log import EmailDeliveryLog
from app.models.email_token import EmailToken
from app.models.user import User

logger = logging.getLogger("trustshare.email")


def _to_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _sanitize_provider_error(raw: Any) -> str:
    text = str(raw or "Unknown email provider failure")
    api_key = (settings.RESEND_API_KEY or "").strip()
    if api_key:
        text = text.replace(api_key, "[REDACTED]")
    return text[:480]


def get_email_delivery_posture() -> Dict[str, Any]:
    """Returns honest configuration status for Notification/Settings health reporting without exposing secrets."""
    if not settings.EMAIL_ENABLED:
        return {
            "enabled": False,
            "configured": False,
            "provider": "resend",
            "status": "DISABLED",
            "detail": "Transactional email delivery is disabled via EMAIL_ENABLED=false.",
        }
    if not settings.RESEND_API_KEY.strip() or not settings.EMAIL_FROM.strip():
        return {
            "enabled": False,
            "configured": False,
            "provider": "resend",
            "status": "NOT_CONFIGURED",
            "detail": "RESEND_API_KEY or EMAIL_FROM is not configured; only in-app notifications are dispatched.",
        }
    sender = settings.EMAIL_FROM.strip()
    sender_mode = "resend_onboarding_sandbox" if "onboarding@resend.dev" in sender.lower() else "verified_domain"
    return {
        "enabled": True,
        "configured": True,
        "provider": "resend",
        "status": "CONFIGURED",
        "sender_mode": sender_mode,
        "from_address": sender,
        "detail": (
            "Resend configured with onboarding@resend.dev (sandbox recipient restrictions apply)."
            if sender_mode == "resend_onboarding_sandbox"
            else "Resend configured with verified sender domain."
        ),
    }


def _record_email_log(
    db: Optional[Session],
    *,
    recipient_email: str,
    recipient_user_id: Optional[str],
    email_type: str,
    subject: str,
    delivery_status: str,
    provider_message_id: Optional[str] = None,
    error_message: Optional[str] = None,
) -> None:
    entry = EmailDeliveryLog(
        recipient_user_id=recipient_user_id,
        recipient_email=recipient_email.strip().lower()[:255],
        email_type=email_type[:64],
        subject=subject[:255],
        provider="resend",
        status=delivery_status[:32],
        provider_message_id=provider_message_id[:128] if provider_message_id else None,
        error_message=_sanitize_provider_error(error_message) if error_message else None,
    )
    try:
        with SessionLocal() as log_db:
            log_db.add(entry)
            log_db.commit()
    except Exception as exc:
        logger.warning("Failed to record EmailDeliveryLog: %s", exc)


def _render_trustshare_layout(
    *,
    badge_text: str,
    heading: str,
    intro: str,
    cta_label: Optional[str] = None,
    cta_url: Optional[str] = None,
    meta_rows: Optional[list[tuple[str, str]]] = None,
    footer_note: str = "If you did not initiate this request, you can safely ignore this email or contact your TrustShare administrator.",
) -> Tuple[str, str]:
    """Builds responsive, XSS-escaped TrustShare HTML and plain-text email bodies."""
    esc_badge = html.escape(badge_text)
    esc_heading = html.escape(heading)
    esc_intro = html.escape(intro)
    esc_footer = html.escape(footer_note)

    meta_html = ""
    meta_text_lines = []
    if meta_rows:
        items_html = "".join(
            f'<tr><td style="padding:6px 12px;font-size:13px;color:#344256;border-bottom:1px solid #E5E7EB;"><strong>{html.escape(k)}:</strong> {html.escape(v)}</td></tr>'
            for k, v in meta_rows
        )
        meta_html = (
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
            'style="margin:18px 0;background:#F8FAF8;border:1px solid #DCFCE7;border-radius:10px;">'
            f"{items_html}</table>"
        )
        meta_text_lines = [f"- {k}: {v}" for k, v in meta_rows]

    cta_html = ""
    cta_text = ""
    if cta_label and cta_url:
        safe_url = html.escape(cta_url, quote=True)
        safe_label = html.escape(cta_label)
        cta_html = (
            '<div style="margin:24px 0;">'
            f'<a href="{safe_url}" style="display:inline-block;background:#15803D;color:#FFFFFF;'
            'text-decoration:none;font-weight:600;font-size:14px;padding:12px 24px;border-radius:10px;">'
            f"{safe_label}</a>"
            "</div>"
            f'<p style="margin:10px 0 0;font-size:12px;color:#4B5563;word-break:break-all;">'
            f'Or open this link in your browser:<br /><span style="color:#166534;">{safe_url}</span></p>'
        )
        cta_text = f"\n{cta_label}: {cta_url}\n"

    html_body = f"""<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1.0" /></head>
<body style="margin:0;padding:0;background:#F4F7F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#101722;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;background:#FFFFFF;border:1px solid #D1FAE5;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:#166534;padding:20px 28px;">
              <div style="font-size:18px;font-weight:700;color:#FFFFFF;letter-spacing:-0.01em;">TrustShare Vault</div>
              <div style="font-size:12px;color:#DCFCE7;margin-top:2px;">AES-256-GCM Encrypted File Sharing</div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <span style="display:inline-block;background:#DCFCE7;color:#166534;font-size:11px;font-weight:700;letter-spacing:0.05em;text-transform:uppercase;padding:4px 10px;border-radius:999px;">
                {esc_badge}
              </span>
              <h1 style="margin:14px 0 10px;font-size:20px;line-height:1.3;color:#101722;">{esc_heading}</h1>
              <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#344256;">{esc_intro}</p>
              {meta_html}
              {cta_html}
              <hr style="border:none;border-top:1px solid #E5E7EB;margin:24px 0 16px;" />
              <p style="margin:0;font-size:12px;line-height:1.5;color:#6B7280;">{esc_footer}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""

    text_lines = [
        "TrustShare Vault — Secure File Sharing",
        f"[{badge_text}] {heading}",
        "",
        intro,
        *meta_text_lines,
        cta_text,
        footer_note,
    ]
    return html_body, "\n".join(line for line in text_lines if line is not None)


def send_transactional_email(
    db: Optional[Session],
    *,
    recipient_email: str,
    recipient_user_id: Optional[str],
    email_type: str,
    subject: str,
    html_body: str,
    text_body: str,
) -> Dict[str, Any]:
    """
    Sends an email through Resend only when configuration is complete.
    Returns explicit delivery status metadata; never leaks secrets or raises to caller UI unexpectedly.
    """
    clean_recipient = (recipient_email or "").strip().lower()
    if not clean_recipient or "@" not in clean_recipient:
        return {"sent": False, "status": "SKIPPED_INVALID_RECIPIENT", "provider": "resend"}

    if not settings.is_email_configured:
        posture = get_email_delivery_posture()
        is_disabled = not settings.EMAIL_ENABLED
        log_status = "SKIPPED_DISABLED" if is_disabled else "SKIPPED_NOT_CONFIGURED"
        ret_status = "SKIPPED_DISABLED" if is_disabled else posture["status"]
        _record_email_log(
            db,
            recipient_email=clean_recipient,
            recipient_user_id=recipient_user_id,
            email_type=email_type,
            subject=subject,
            delivery_status=log_status,
            error_message=posture["detail"],
        )
        return {
            "sent": False,
            "status": ret_status,
            "provider": "resend",
            "detail": posture["detail"],
        }

    try:
        resend.api_key = settings.RESEND_API_KEY.strip()
        params: resend.Emails.SendParams = {
            "from": settings.EMAIL_FROM.strip(),
            "to": [clean_recipient],
            "subject": subject[:200],
            "html": html_body,
            "text": text_body,
        }
        result = resend.Emails.send(params)
        msg_id = result.get("id") if isinstance(result, dict) else getattr(result, "id", None)
        _record_email_log(
            db,
            recipient_email=clean_recipient,
            recipient_user_id=recipient_user_id,
            email_type=email_type,
            subject=subject,
            delivery_status="SENT",
            provider_message_id=str(msg_id) if msg_id else None,
        )
        return {
            "sent": True,
            "status": "SENT",
            "provider": "resend",
            "message_id": str(msg_id) if msg_id else None,
        }
    except Exception as exc:
        safe_err = _sanitize_provider_error(exc)
        logger.warning("Resend delivery failed (%s -> %s): %s", email_type, clean_recipient, safe_err)
        _record_email_log(
            db,
            recipient_email=clean_recipient,
            recipient_user_id=recipient_user_id,
            email_type=email_type,
            subject=subject,
            delivery_status="FAILED",
            error_message=safe_err,
        )
        return {
            "sent": False,
            "status": "FAILED",
            "provider": "resend",
            "detail": "Email delivery request was rejected by provider.",
        }


def create_email_token(
    db: Session,
    *,
    user: User,
    purpose: str,
    expires_delta: timedelta,
) -> str:
    """
    Invalidates prior unused tokens for (user, purpose), creates a single-use SHA-256 hashed
    token in PostgreSQL/SQLite, and returns the raw opaque token strictly in memory.
    """
    now = datetime.now(timezone.utc)
    (
        db.query(EmailToken)
        .filter(
            EmailToken.user_id == user.id,
            EmailToken.purpose == purpose,
            EmailToken.used_at.is_(None),
        )
        .update({"used_at": now}, synchronize_session=False)
    )

    raw_token = generate_opaque_token(32)
    row = EmailToken(
        user_id=user.id,
        purpose=purpose,
        token_hash=hash_opaque_token(raw_token),
        target_email=user.email.lower().strip(),
        expires_at=now + expires_delta,
    )
    db.add(row)
    db.commit()
    return raw_token


def consume_email_token(
    db: Session,
    *,
    raw_token: str,
    purpose: str,
) -> Tuple[EmailToken, User]:
    """
    Validates a submitted verification or reset token against its SHA-256 hash,
    enforces expiration and single-use atomically, and returns (token_row, user).
    """
    token_hash = hash_opaque_token((raw_token or "").strip())
    query = db.query(EmailToken).filter(
        EmailToken.token_hash == token_hash,
        EmailToken.purpose == purpose,
    )
    try:
        row = query.with_for_update().first()
    except Exception:
        row = query.first()

    if not row:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid verification or reset token.",
        )

    now = datetime.now(timezone.utc)
    if row.used_at is not None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This token has already been used. Request a new link if needed.",
        )

    if now > _to_utc(row.expires_at):
        row.used_at = now
        db.add(row)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This token has expired. Request a new link.",
        )

    # Atomic single-use claim to prevent concurrent replay
    claimed = (
        db.query(EmailToken)
        .filter(EmailToken.id == row.id, EmailToken.used_at.is_(None))
        .update({"used_at": now}, synchronize_session=False)
    )
    if not claimed:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This token has already been consumed.",
        )

    user = db.query(User).filter(User.id == row.user_id).first()
    if not user:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Associated user account not found.")

    db.commit()
    db.refresh(row)
    return row, user


def send_verification_email(db: Session, *, user: User) -> Dict[str, Any]:
    raw_token = create_email_token(
        db,
        user=user,
        purpose="email_verification",
        expires_delta=timedelta(hours=settings.EMAIL_VERIFICATION_EXPIRE_HOURS),
    )
    verify_url = f"{settings.resolved_app_url}/verify-email?token={quote(raw_token, safe='')}"
    html_body, text_body = _render_trustshare_layout(
        badge_text="Email Verification",
        heading=f"Verify your TrustShare email, {user.full_name}",
        intro="Confirm ownership of this email address to finish securing your TrustShare account.",
        cta_label="Verify Email Address",
        cta_url=verify_url,
        meta_rows=[
            ("Account", user.email),
            ("Role", user.role),
            ("Valid for", f"{settings.EMAIL_VERIFICATION_EXPIRE_HOURS} hours (single-use)"),
        ],
    )
    return send_transactional_email(
        db,
        recipient_email=user.email,
        recipient_user_id=user.id,
        email_type="EMAIL_VERIFICATION",
        subject="Verify your TrustShare account email",
        html_body=html_body,
        text_body=text_body,
    )


def send_password_reset_email(db: Session, *, user: User) -> Dict[str, Any]:
    raw_token = create_email_token(
        db,
        user=user,
        purpose="password_reset",
        expires_delta=timedelta(minutes=settings.PASSWORD_RESET_EXPIRE_MINUTES),
    )
    reset_url = f"{settings.resolved_app_url}/reset-password?token={quote(raw_token, safe='')}"
    html_body, text_body = _render_trustshare_layout(
        badge_text="Password Reset",
        heading="Reset your TrustShare password",
        intro="A password reset was requested for your TrustShare account. Completing this reset will revoke all active refresh sessions.",
        cta_label="Reset Password",
        cta_url=reset_url,
        meta_rows=[
            ("Account", user.email),
            ("Expires in", f"{settings.PASSWORD_RESET_EXPIRE_MINUTES} minutes (single-use)"),
        ],
        footer_note="If you did not request a password reset, no changes have been made and your password remains safe.",
    )
    return send_transactional_email(
        db,
        recipient_email=user.email,
        recipient_user_id=user.id,
        email_type="PASSWORD_RESET",
        subject="Reset your TrustShare password",
        html_body=html_body,
        text_body=text_body,
    )


def send_file_share_invitation_email(
    db: Session,
    *,
    recipient_email: str,
    recipient_user: Optional[User],
    sender_name: str,
    file_name: str,
    access_level: str,
    share_token: str,
    expires_at: Optional[datetime] = None,
) -> Dict[str, Any]:
    if recipient_user is not None and not recipient_user.email_notifications_enabled:
        return {"sent": False, "status": "OPTED_OUT", "provider": "resend"}

    share_url = f"{settings.resolved_app_url}/?share={quote(share_token, safe='')}"
    expiry_text = _to_utc(expires_at).strftime("%Y-%m-%d %H:%M UTC") if expires_at else "No expiration set"
    html_body, text_body = _render_trustshare_layout(
        badge_text="Secure Share Invitation",
        heading=f"{sender_name} shared a file with you",
        intro=f"You have been granted {access_level} access to an encrypted TrustShare file.",
        cta_label="Open Shared File",
        cta_url=share_url,
        meta_rows=[
            ("File", file_name),
            ("Permission", access_level.capitalize()),
            ("Shared by", sender_name),
            ("Expires", expiry_text),
        ],
    )
    return send_transactional_email(
        db,
        recipient_email=recipient_email,
        recipient_user_id=recipient_user.id if recipient_user else None,
        email_type="FILE_SHARE_INVITATION",
        subject=f"TrustShare: {sender_name} shared '{file_name}' with you",
        html_body=html_body,
        text_body=text_body,
    )


def send_permission_changed_email(
    db: Session,
    *,
    recipient_email: str,
    recipient_user: Optional[User],
    actor_name: str,
    file_name: str,
    change_summary: str,
) -> Dict[str, Any]:
    if recipient_user is not None and not recipient_user.email_notifications_enabled:
        return {"sent": False, "status": "OPTED_OUT", "provider": "resend"}

    html_body, text_body = _render_trustshare_layout(
        badge_text="Access Updated",
        heading=f"Sharing permissions updated for '{file_name}'",
        intro=change_summary,
        cta_label="Open TrustShare Workspace",
        cta_url=f"{settings.resolved_app_url}/shared",
        meta_rows=[
            ("File", file_name),
            ("Updated by", actor_name),
        ],
    )
    return send_transactional_email(
        db,
        recipient_email=recipient_email,
        recipient_user_id=recipient_user.id if recipient_user else None,
        email_type="PERMISSION_CHANGED",
        subject=f"TrustShare: Permission update on '{file_name}'",
        html_body=html_body,
        text_body=text_body,
    )


def send_security_alert_email(
    db: Optional[Session],
    *,
    user: User,
    event_title: str,
    description: str,
    severity: str = "MEDIUM",
    resource: Optional[str] = None,
    bypass_opt_out: bool = False,
) -> Dict[str, Any]:
    if not bypass_opt_out and not user.email_notifications_enabled:
        return {"sent": False, "status": "OPTED_OUT", "provider": "resend"}

    meta = [
        ("Account", user.email),
        ("Severity", severity.upper()),
    ]
    if resource:
        meta.append(("Resource", resource))

    html_body, text_body = _render_trustshare_layout(
        badge_text=f"Security Alert • {severity.upper()}",
        heading=event_title,
        intro=description,
        cta_label="Review Account & Security Settings",
        cta_url=f"{settings.resolved_app_url}/settings",
        meta_rows=meta,
    )
    return send_transactional_email(
        db,
        recipient_email=user.email,
        recipient_user_id=user.id,
        email_type="SECURITY_ALERT",
        subject=f"TrustShare Security Alert: {event_title}",
        html_body=html_body,
        text_body=text_body,
    )


def send_org_invitation_email(
    db: Session,
    *,
    recipient_email: str,
    recipient_user: Optional[User],
    organization_name: str,
    inviter_name: str,
    member_role: str,
    invite_token: str,
    expires_at: Optional[datetime] = None,
) -> Dict[str, Any]:
    if recipient_user is not None and not recipient_user.email_notifications_enabled:
        return {"sent": False, "status": "OPTED_OUT", "provider": "resend"}

    invite_url = f"{settings.resolved_app_url}/?org_invite={quote(invite_token, safe='')}"
    expiry_text = _to_utc(expires_at).strftime("%Y-%m-%d %H:%M UTC") if expires_at else "7 days"
    html_body, text_body = _render_trustshare_layout(
        badge_text="Organization Workspace Invite",
        heading=f"Join {organization_name} on TrustShare",
        intro=f"{inviter_name} invited you to collaborate in the '{organization_name}' organization workspace with {member_role} access.",
        cta_label="Accept Organization Invitation",
        cta_url=invite_url,
        meta_rows=[
            ("Organization", organization_name),
            ("Access Level", member_role.capitalize()),
            ("Invited by", inviter_name),
            ("Expires", expiry_text),
        ],
    )
    return send_transactional_email(
        db,
        recipient_email=recipient_email,
        recipient_user_id=recipient_user.id if recipient_user else None,
        email_type="ORGANIZATION_INVITATION",
        subject=f"TrustShare: Invitation to join {organization_name}",
        html_body=html_body,
        text_body=text_body,
    )
