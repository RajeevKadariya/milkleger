"""Importing this module registers every table on ``Base.metadata``."""

from app.db.base import Base
from app.models.audit import AppSetting, AuditLog
from app.models.customer import Customer
from app.models.delivery import CustomerDeliveryProfile, DeliveryItem, DeliveryRegister
from app.models.expense import Expense, ExpenseCategory
from app.models.inventory import InventoryMovement
from app.models.milk import MilkCollection
from app.models.party import Farmer, FarmerPayment
from app.models.product import InventoryItem, Product
from app.models.production import ProductionBatch, ProductionBatchInput
from app.models.sales import Payment, Sale, SaleItem
from app.models.user import User

__all__ = [
    "AppSetting",
    "AuditLog",
    "Base",
    "Customer",
    "CustomerDeliveryProfile",
    "DeliveryItem",
    "DeliveryRegister",
    "Expense",
    "ExpenseCategory",
    "Farmer",
    "FarmerPayment",
    "InventoryItem",
    "InventoryMovement",
    "MilkCollection",
    "Payment",
    "Product",
    "ProductionBatch",
    "ProductionBatchInput",
    "Sale",
    "SaleItem",
    "User",
]
