"""multi product deliveries

A regular customer can now receive several products on the same shift
(milk + curd + paneer). The profile unique key therefore includes the
product, and delivery items snapshot their own product id so an item no
longer depends on a profile existing forever.

Revision ID: 4cd20d667592
Revises: c08d01047fb5
Create Date: 2026-10-23 15:58:18.161485

"""
from __future__ import annotations

from collections.abc import Sequence

from alembic import op
import sqlalchemy as sa


revision: str = '4cd20d667592'
down_revision: str | None = 'c08d01047fb5'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # One standing product per customer and shift -> one per product.
    with op.batch_alter_table("customer_delivery_profiles") as batch_op:
        batch_op.drop_constraint(
            "uq_customer_delivery_profiles_customer_shift", type_="unique"
        )
        batch_op.create_unique_constraint(
            "uq_customer_delivery_profiles_customer_product_shift",
            ["customer_id", "product_id", "shift"],
        )

    # Snapshot the product on the item. Existing rows can derive it from the
    # profile they were created from. Items whose profile was removed (SET
    # NULL) keep a null product; new rows always set it.
    op.add_column(
        "delivery_items", sa.Column("product_id", sa.Integer(), nullable=True)
    )
    op.execute(
        """
        UPDATE delivery_items
        SET product_id = (
            SELECT customer_delivery_profiles.product_id
            FROM customer_delivery_profiles
            WHERE customer_delivery_profiles.id = delivery_items.profile_id
        )
        WHERE product_id IS NULL
        """
    )
    with op.batch_alter_table("delivery_items") as batch_op:
        batch_op.create_foreign_key(
            "fk_delivery_items_product_id_products",
            "products",
            ["product_id"],
            ["id"],
            ondelete="RESTRICT",
        )
        batch_op.create_index("ix_delivery_items_product_id", ["product_id"])
        batch_op.drop_constraint(
            "uq_delivery_items_register_customer", type_="unique"
        )
        batch_op.create_unique_constraint(
            "uq_delivery_items_register_customer_product",
            ["register_id", "customer_id", "product_id"],
        )


def downgrade() -> None:
    # Downgrading only succeeds when no customer has several products in one
    # register/shift. The unique constraints then fail loudly instead of
    # silently discarding delivery lines.
    with op.batch_alter_table("delivery_items") as batch_op:
        batch_op.drop_constraint(
            "uq_delivery_items_register_customer_product", type_="unique"
        )
        batch_op.create_unique_constraint(
            "uq_delivery_items_register_customer", ["register_id", "customer_id"]
        )
        batch_op.drop_index("ix_delivery_items_product_id")
        batch_op.drop_constraint(
            "fk_delivery_items_product_id_products", type_="foreignkey"
        )
        batch_op.drop_column("product_id")

    with op.batch_alter_table("customer_delivery_profiles") as batch_op:
        batch_op.drop_constraint(
            "uq_customer_delivery_profiles_customer_product_shift", type_="unique"
        )
        batch_op.create_unique_constraint(
            "uq_customer_delivery_profiles_customer_shift",
            ["customer_id", "shift"],
        )
