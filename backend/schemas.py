"""Pydantic request models matching frontend API calls in src/api/client.js."""
from typing import Literal, Optional
from pydantic import BaseModel, Field

RoleType = Literal["admin", "sales", "account", "warehouse"]
VatType = Literal["Exclude 7%", "Include 7%", "No VAT"]
PaymentPlanType = Literal["full", "split2", "split3"]


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=1)
    password: str = Field(..., min_length=1)
    role: Optional[RoleType] = None


class ProductCreate(BaseModel):
    name: str = Field(..., min_length=1)
    category: str = Field(..., min_length=1)
    unit: str = "แพ็ค"
    stock: int = Field(0, ge=0)
    price: float = Field(0, ge=0)


class ProductUpdate(BaseModel):
    name: str = Field(..., min_length=1)
    category: str = Field(..., min_length=1)
    unit: Optional[str] = None
    stock: int = Field(0, ge=0)
    exported: int = Field(0, ge=0)
    price: float = Field(0, ge=0)


class RestockRequest(BaseModel):
    qty: int = Field(..., gt=0)


class RenameCategoryRequest(BaseModel):
    oldName: str = Field(..., min_length=1)
    newName: str = Field(..., min_length=1)


class CustomerCreate(BaseModel):
    name: str = Field(..., min_length=1)
    vatType: VatType = "Exclude 7%"
    taxId: str = ""
    phone: str = "-"
    address: str = ""


class CustomerUpdate(BaseModel):
    name: str = Field(..., min_length=1)
    vatType: VatType = "Exclude 7%"
    taxId: Optional[str] = None
    phone: str = "-"
    address: Optional[str] = None


class QuotationCreate(BaseModel):
    customerId: str = Field(..., min_length=1)
    salesUserId: Optional[str] = None
    subtotal: float = Field(0, ge=0)
    vatAmount: float = Field(0, ge=0)
    grandTotal: float = Field(0, ge=0)


class SalesOrderCreate(BaseModel):
    customerId: str = Field(..., min_length=1)
    productId: str = Field(..., min_length=1)
    orderedQty: int = Field(..., gt=0)
    paymentPlan: PaymentPlanType = "full"
    firstPayAmount: Optional[float] = Field(None, ge=0)


class SalesOrderPayRequest(BaseModel):
    amount: Optional[float] = Field(None, gt=0)


class PurchaseOrderCreate(BaseModel):
    productId: str = Field(..., min_length=1)
    supplier: str = Field(..., min_length=1)
    orderedQty: int = Field(..., gt=0)
    unitCost: Optional[float] = Field(None, ge=0)


class PurchaseOrderReceiveRequest(BaseModel):
    invoiceRef: str = ""
    receivedQty: int = Field(..., gt=0)
    verified: bool = True
    receivedBy: str = "warehouse"


class UserCreate(BaseModel):
    username: str = Field(..., min_length=1)
    role: RoleType = "sales"
    password: Optional[str] = None
    active: bool = True


class UserUpdate(BaseModel):
    username: Optional[str] = None
    role: Optional[RoleType] = None
    password: Optional[str] = None
    active: Optional[bool] = None
