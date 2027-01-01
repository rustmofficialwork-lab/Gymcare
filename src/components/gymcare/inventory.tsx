import { useState, type FormEvent } from "react";
import { AlertTriangle, Download, Package, Plus, Search, Wrench } from "lucide-react";
import { PageHeader, Panel, SaveButton, StatusBadge, useWorkspace } from "./workspace";
import { Choice } from "./members";
import { PaginationBar } from "./v5-widgets";
import {
  addInventoryItem,
  buildSmartReportCsv,
  getInventory,
  getInventoryMovements,
  isLowStock,
  isMaintenanceDue,
  recordInventoryMovement,
} from "@/lib/analytics";
import {
  canManagePlans,
  downloadCsv,
  paginate,
  prettyDate,
  type EquipmentCondition,
  type InventoryItem,
} from "@/lib/gymcare";
import { liveAddInventoryItem, liveRecordInventoryMovement } from "@/lib/live-data";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";

const CONDITION_LABEL: Record<EquipmentCondition, string> = {
  excellent: "Excellent",
  good: "Good",
  fair: "Fair",
  needs_maintenance: "Needs maintenance",
  out_of_service: "Out of service",
};

export function Inventory() {
  const { gym, state, role, save, activeDay, isLive, refreshLive } = useWorkspace();
  const [q, setQ] = useState("");
  const [category, setCategory] = useState("All categories");
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [itemType, setItemType] = useState<"equipment" | "consumable">("equipment");
  const [condition, setCondition] = useState<EquipmentCondition>("good");
  const [moveTarget, setMoveTarget] = useState<InventoryItem | null>(null);
  const [moveType, setMoveType] = useState<"restock" | "consume" | "maintenance" | "adjustment">(
    "maintenance",
  );

  const items = getInventory(state, gym, isLive);
  const movements = getInventoryMovements(state);
  const editable = canManagePlans(role);

  const categories = ["All categories", ...Array.from(new Set(items.map((i) => i.category)))];
  const filtered = items.filter(
    (i) =>
      (i.name + " " + i.category + " " + (i.notes ?? "")).toLowerCase().includes(q.toLowerCase()) &&
      (category === "All categories" || i.category === category),
  );
  const paged = paginate(filtered, page, 10);

  const dueCount = items.filter((i) => isMaintenanceDue(i, activeDay)).length;
  const lowStockCount = items.filter((i) => isLowStock(i)).length;

  async function handleAdd(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const input = {
      name: String(form.get("name") ?? "").trim(),
      category: String(form.get("category") ?? "Strength").trim(),
      itemType,
      condition,
      quantity: Number(form.get("quantity") ?? 1),
      minQuantity: Number(form.get("minQuantity") ?? 0),
      purchaseDate: String(form.get("purchaseDate") ?? "").trim(),
      nextMaintenanceDate: String(form.get("nextMaintenanceDate") ?? "").trim(),
      notes: String(form.get("notes") ?? "").trim(),
    };
    if (!input.name) return;

    if (isLive) {
      const res = await liveAddInventoryItem(gym, input);
      if (res.ok) {
        toast.success(`Added "${input.name}" to inventory.`);
        setAddOpen(false);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to add item.");
      }
      return;
    }

    const next = addInventoryItem(state, gym, input, isLive);
    if (await save(next)) {
      toast.success(`Added "${input.name}" to inventory.`);
      setAddOpen(false);
    }
  }

  async function handleMovement(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!moveTarget) return;
    const form = new FormData(e.currentTarget);
    const rawQty = Number(form.get("quantityDelta") ?? 0);
    const nextMaint = String(form.get("nextMaintenanceDate") ?? "").trim();
    const notes = String(form.get("notes") ?? "").trim();

    if (isLive) {
      const delta =
        moveType === "consume"
          ? -Math.abs(rawQty)
          : moveType === "restock"
            ? Math.abs(rawQty)
            : rawQty;
      const res = await liveRecordInventoryMovement(gym, {
        itemId: moveTarget.id,
        itemName: moveTarget.name,
        movementType: moveType,
        quantityDelta: delta,
        newQuantity: Math.max(0, moveTarget.quantity + delta),
        nextMaintenanceDate: nextMaint,
        notes,
        activeDay,
      });
      if (res.ok) {
        toast.success("Inventory movement recorded.");
        setMoveTarget(null);
        await refreshLive();
      } else {
        toast.error(res.error ?? "Unable to record movement.");
      }
      return;
    }

    const next = recordInventoryMovement(
      state,
      gym,
      {
        itemId: moveTarget.id,
        movementType: moveType,
        quantityDelta: rawQty,
        nextMaintenanceDate: nextMaint,
        notes,
      },
      isLive,
      activeDay,
    );
    if (await save(next)) {
      toast.success("Inventory movement recorded.");
      setMoveTarget(null);
    }
  }

  return (
    <>
      <PageHeader
        title="Inventory"
        description="Track equipment condition, maintenance reminders, and consumable stock movements."
      >
        <button
          className="secondary-button"
          disabled={!items.length}
          onClick={() => {
            const report = buildSmartReportCsv(
              "inventory_maintenance",
              state,
              gym,
              activeDay,
              isLive,
            );
            downloadCsv(report.filename, report.csv);
            toast.success("Inventory report exported to CSV.");
          }}
        >
          <Download size={15} /> Export CSV
        </button>
        {editable && (
          <button className="primary-button" onClick={() => setAddOpen(true)}>
            <Plus size={16} /> Add item
          </button>
        )}
      </PageHeader>

      <div className="summary-tabs">
        <span>
          <strong>{items.length}</strong> Total items
        </span>
        <span>
          <strong>{items.filter((i) => i.itemType === "equipment").length}</strong> Equipment
        </span>
        <span>
          <strong>{items.filter((i) => i.itemType === "consumable").length}</strong> Consumables
        </span>
        <span>
          <strong>{dueCount}</strong> Maintenance due
        </span>
        <span>
          <strong>{lowStockCount}</strong> Low stock
        </span>
      </div>

      {(dueCount > 0 || lowStockCount > 0) && (
        <div className="notice warning-notice" role="status">
          <AlertTriangle size={18} />
          <p>
            {dueCount > 0 && `${dueCount} equipment item(s) need maintenance within 7 days. `}
            {lowStockCount > 0 && `${lowStockCount} consumable(s) are at or below minimum stock.`}
          </p>
        </div>
      )}

      <Panel
        title="Inventory register"
        subtitle="Isolated per gym and kept strictly separate from membership and payment tables."
      >
        <div className="filter-row">
          <div className="search-field">
            <Search size={17} />
            <input
              aria-label="Search inventory"
              placeholder="Search equipment, category, or notes…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div className="filter-select">
            <Choice
              value={category}
              onChange={(v) => {
                setCategory(v);
                setPage(1);
              }}
              label="Filter category"
              options={categories}
            />
          </div>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>ITEM</th>
                <th>CATEGORY</th>
                <th>CONDITION</th>
                <th>STOCK</th>
                <th>NEXT MAINTENANCE</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {paged.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <strong>{item.name}</strong>
                    <small className="block muted">{item.itemType}</small>
                  </td>
                  <td>{item.category}</td>
                  <td>
                    <StatusBadge value={CONDITION_LABEL[item.condition]} />
                  </td>
                  <td>
                    <strong>{item.quantity}</strong>
                    {isLowStock(item) && (
                      <small className="block form-error">Low (min {item.minQuantity})</small>
                    )}
                  </td>
                  <td>
                    {item.nextMaintenanceDate ? prettyDate(item.nextMaintenanceDate) : "—"}
                    {isMaintenanceDue(item, activeDay) && (
                      <small className="block form-error">Due / attention</small>
                    )}
                  </td>
                  <td>
                    {editable && (
                      <button
                        className="subtle-button"
                        onClick={() => {
                          setMoveTarget(item);
                          setMoveType(item.itemType === "consumable" ? "restock" : "maintenance");
                        }}
                      >
                        <Wrench size={13} /> Log update
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!filtered.length && (
            <div className="empty-state">
              <Package size={30} />
              <h3>No inventory items</h3>
              <p>Add equipment or consumables to begin tracking maintenance and stock.</p>
            </div>
          )}
        </div>
        <PaginationBar
          page={paged.page}
          totalPages={paged.totalPages}
          total={paged.total}
          onPage={setPage}
        />
      </Panel>

      <Panel
        title="Stock & maintenance history"
        subtitle="Append-only movement log for consumables and maintenance actions."
        className="mt-panel"
      >
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>ITEM</th>
                <th>TYPE</th>
                <th>DELTA</th>
                <th>NOTES</th>
                <th>DATE</th>
              </tr>
            </thead>
            <tbody>
              {movements.slice(0, 15).map((mv) => (
                <tr key={mv.id}>
                  <td>{mv.itemName ?? mv.item_id}</td>
                  <td>{mv.movementType}</td>
                  <td>{mv.quantityDelta >= 0 ? `+${mv.quantityDelta}` : mv.quantityDelta}</td>
                  <td>{mv.notes ?? "—"}</td>
                  <td>{prettyDate(mv.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!movements.length && (
            <div className="empty-state">
              <p>No stock movements or maintenance logs recorded yet.</p>
            </div>
          )}
        </div>
      </Panel>

      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent>
          <DialogTitle>Add inventory item</DialogTitle>
          <DialogDescription>Record gym equipment or a consumable supply item.</DialogDescription>
          <form className="member-form" onSubmit={handleAdd}>
            <label>
              Item name
              <input name="name" required maxLength={80} placeholder="e.g. Concept2 Rower #2" />
            </label>
            <div className="form-grid">
              <label>
                Category
                <input name="category" defaultValue="Strength" required maxLength={40} />
              </label>
              <label>
                Type
                <Choice
                  value={itemType}
                  onChange={(v) => setItemType(v as "equipment" | "consumable")}
                  label="Item type"
                  options={["equipment", "consumable"]}
                />
              </label>
            </div>
            <div className="form-grid">
              <label>
                Condition
                <Choice
                  value={condition}
                  onChange={(v) => setCondition(v as EquipmentCondition)}
                  label="Condition"
                  options={["excellent", "good", "fair", "needs_maintenance", "out_of_service"]}
                />
              </label>
              <label>
                Quantity
                <input name="quantity" type="number" min={0} defaultValue={1} required />
              </label>
              <label>
                Min stock threshold
                <input name="minQuantity" type="number" min={0} defaultValue={0} required />
              </label>
              <label>
                Purchase date
                <input name="purchaseDate" type="date" />
              </label>
            </div>
            <label>
              Next maintenance date (optional)
              <input name="nextMaintenanceDate" type="date" />
            </label>
            <label>
              Notes (optional)
              <input name="notes" maxLength={160} />
            </label>
            <div className="modal-actions">
              <button type="button" className="secondary-button" onClick={() => setAddOpen(false)}>
                Cancel
              </button>
              <SaveButton>Add item</SaveButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(moveTarget)} onOpenChange={() => setMoveTarget(null)}>
        <DialogContent>
          <DialogTitle>Log movement / maintenance</DialogTitle>
          <DialogDescription>{moveTarget?.name}</DialogDescription>
          <form className="member-form" onSubmit={handleMovement}>
            <label>
              Action type
              <Choice
                value={moveType}
                onChange={(v) =>
                  setMoveType(v as "restock" | "consume" | "maintenance" | "adjustment")
                }
                label="Movement type"
                options={["maintenance", "restock", "consume", "adjustment"]}
              />
            </label>
            {moveType !== "maintenance" && (
              <label>
                Quantity change
                <input name="quantityDelta" type="number" defaultValue={1} required />
              </label>
            )}
            {moveType === "maintenance" && (
              <label>
                Next maintenance date
                <input name="nextMaintenanceDate" type="date" />
              </label>
            )}
            <label>
              Notes
              <input name="notes" maxLength={160} placeholder="Service technician or stock note" />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => setMoveTarget(null)}
              >
                Cancel
              </button>
              <SaveButton>Record</SaveButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
