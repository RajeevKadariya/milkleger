"""daily delivery registers

Revision ID: c08d01047fb5
Revises: d21a164df39b
Create Date: 2026-10-23 10:00:00.000000

"""
from __future__ import annotations

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "c08d01047fb5"
down_revision: str | None = "d21a164df39b"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "customer_delivery_profiles",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("customer_id", sa.Integer(), nullable=False),
        sa.Column("product_id", sa.Integer(), nullable=False),
        sa.Column(
            "shift",
            sa.Enum(
                "morning", "evening", name="shift", native_enum=False, length=32
            ),
            nullable=False,
        ),
        sa.Column("default_quantity", sa.Numeric(precision=14, scale=3), nullable=False),
        sa.Column("is_active", sa.Boolean(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "default_quantity > 0",
            name=op.f("ck_customer_delivery_profiles_default_quantity_positive"),
        ),
        sa.ForeignKeyConstraint(
            ["customer_id"],
            ["customers.id"],
            name=op.f("fk_customer_delivery_profiles_customer_id_customers"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["product_id"],
            ["products.id"],
            name=op.f("fk_customer_delivery_profiles_product_id_products"),
            ondelete="RESTRICT",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_customer_delivery_profiles")),
        sa.UniqueConstraint(
            "customer_id",
            "shift",
            name="uq_customer_delivery_profiles_customer_shift",
        ),
    )
    with op.batch_alter_table("customer_delivery_profiles", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_customer_delivery_profiles_customer_id"),
            ["customer_id"],
            unique=False,
        )
        batch_op.create_index(
            batch_op.f("ix_customer_delivery_profiles_is_active"),
            ["is_active"],
            unique=False,
        )
        batch_op.create_index(
            batch_op.f("ix_customer_delivery_profiles_product_id"),
            ["product_id"],
            unique=False,
        )
        batch_op.create_index(
            batch_op.f("ix_customer_delivery_profiles_shift"), ["shift"], unique=False
        )

    op.create_table(
        "delivery_registers",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("register_date", sa.Date(), nullable=False),
        sa.Column(
            "shift",
            sa.Enum(
                "morning", "evening", name="shift", native_enum=False, length=32
            ),
            nullable=False,
        ),
        sa.Column("total_quantity", sa.Numeric(precision=14, scale=3), nullable=False),
        sa.Column("total_amount", sa.Numeric(precision=18, scale=2), nullable=False),
        sa.Column("item_count", sa.Integer(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("confirmed_by_id", sa.Integer(), nullable=True),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("correction_count", sa.Integer(), nullable=False),
        sa.Column("last_corrected_by_id", sa.Integer(), nullable=True),
        sa.Column("last_corrected_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_correction_reason", sa.Text(), nullable=True),
        sa.Column("created_by_id", sa.Integer(), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("(CURRENT_TIMESTAMP)"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "total_quantity >= 0", name=op.f("ck_delivery_registers_total_quantity_non_negative")
        ),
        sa.CheckConstraint(
            "total_amount >= 0", name=op.f("ck_delivery_registers_total_amount_non_negative")
        ),
        sa.CheckConstraint(
            "item_count >= 0", name=op.f("ck_delivery_registers_item_count_non_negative")
        ),
        sa.ForeignKeyConstraint(
            ["confirmed_by_id"],
            ["users.id"],
            name=op.f("fk_delivery_registers_confirmed_by_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["created_by_id"],
            ["users.id"],
            name=op.f("fk_delivery_registers_created_by_id_users"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["last_corrected_by_id"],
            ["users.id"],
            name=op.f("fk_delivery_registers_last_corrected_by_id_users"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_delivery_registers")),
        sa.UniqueConstraint("register_date", "shift", name="uq_delivery_registers_date_shift"),
    )
    with op.batch_alter_table("delivery_registers", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_delivery_registers_register_date"),
            ["register_date"],
            unique=False,
        )
        batch_op.create_index(
            batch_op.f("ix_delivery_registers_shift"), ["shift"], unique=False
        )
        batch_op.create_index(
            "ix_delivery_registers_date_shift",
            ["register_date", "shift"],
            unique=False,
        )

    op.create_table(
        "delivery_items",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("register_id", sa.Integer(), nullable=False),
        sa.Column("customer_id", sa.Integer(), nullable=False),
        sa.Column("profile_id", sa.Integer(), nullable=True),
        sa.Column("usual_quantity", sa.Numeric(precision=14, scale=3), nullable=False),
        sa.Column("quantity", sa.Numeric(precision=14, scale=3), nullable=False),
        sa.Column("unit_price", sa.Numeric(precision=18, scale=2), nullable=False),
        sa.Column("amount", sa.Numeric(precision=18, scale=2), nullable=False),
        sa.Column("is_skipped", sa.Boolean(), nullable=False),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.CheckConstraint(
            "usual_quantity > 0", name=op.f("ck_delivery_items_usual_quantity_positive")
        ),
        sa.CheckConstraint(
            "quantity >= 0", name=op.f("ck_delivery_items_quantity_non_negative")
        ),
        sa.CheckConstraint(
            "unit_price >= 0", name=op.f("ck_delivery_items_unit_price_non_negative")
        ),
        sa.CheckConstraint(
            "amount >= 0", name=op.f("ck_delivery_items_amount_non_negative")
        ),
        sa.ForeignKeyConstraint(
            ["customer_id"],
            ["customers.id"],
            name=op.f("fk_delivery_items_customer_id_customers"),
            ondelete="RESTRICT",
        ),
        sa.ForeignKeyConstraint(
            ["profile_id"],
            ["customer_delivery_profiles.id"],
            name=op.f("fk_delivery_items_profile_id_customer_delivery_profiles"),
            ondelete="SET NULL",
        ),
        sa.ForeignKeyConstraint(
            ["register_id"],
            ["delivery_registers.id"],
            name=op.f("fk_delivery_items_register_id_delivery_registers"),
            ondelete="CASCADE",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_delivery_items")),
        sa.UniqueConstraint(
            "register_id", "customer_id", name="uq_delivery_items_register_customer"
        ),
    )
    with op.batch_alter_table("delivery_items", schema=None) as batch_op:
        batch_op.create_index(
            batch_op.f("ix_delivery_items_customer_id"), ["customer_id"], unique=False
        )
        batch_op.create_index(
            batch_op.f("ix_delivery_items_profile_id"), ["profile_id"], unique=False
        )
        batch_op.create_index(
            batch_op.f("ix_delivery_items_register_id"), ["register_id"], unique=False
        )


def downgrade() -> None:
    op.drop_table("delivery_items")
    op.drop_table("delivery_registers")
    op.drop_table("customer_delivery_profiles")
