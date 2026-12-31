"use client";
import { useState } from "react";
import { audio } from "@/game/audio";
import type { BookshopSpotId } from "@/game/gallery";
import type { NetClient } from "@/game/net";
import { T } from "@/i18n/tn";
import type { Role } from "@/lib/activities";
import {
  CUSTOMER_BY_ID,
  DENOMS,
  findMatchingCustomer,
  formatDenom,
  formatDT,
  IS_NOTE,
  ITEM_BY_ID,
  ITEMS,
  LEVEL_TITLES,
  nextLevelAt,
  shopLevel,
  UPGRADES,
  type BookshopCmd,
  type BookshopView,
  type BowColor,
  type ItemDef,
} from "@/lib/bookshop";
import { Dock, KeyHint } from "./Activities";
import Icon, { type IconName } from "./Icon";
import Modal from "./Modal";
import { useArrived, useTender } from "@/m011/hooks";
import { M011 } from "@/m011/words";

const ITEM_ICON: Record<ItemDef["icon"], IconName> = {
  book: "book",
  poetry: "poetry",
  journal: "journal",
  pen: "pen",
  washi: "washi",
  bookmark: "bookmark",
};

const BOW_SWATCH: Record<BowColor, string> = {
  rose: "#e0668f",
  gold: "#ffd27a",
  blue: "#3f86b8",
};

export type ShopActionProps = {
  view: BookshopView;
  role: Role;
  net: React.RefObject<NetClient | null>;
  say: (t: string) => void;
  touch: boolean;
};

async function sendShop(net: React.RefObject<NetClient | null>, say: (t: string) => void, cmd: BookshopCmd, onOk?: (ev?: string, amount?: number) => void) {
  if (!net.current) return false;
  const r = await net.current.bookshop(cmd);
  if (r.ok) {
    onOk?.(r.event, r.amount);
    return true;
  }
  if (r.code === "hands_full") say(T.bookshop.handsFull);
  else if (r.code === "already_wrapped") say(T.bookshop.alreadyWrapped);
  else if (r.code === "empty_hand") say(T.bookshop.dropEmpty);
  else if (r.code === "mismatch") say(T.bookshop.dropWrong);
  else if (r.code === "funds") say(T.bookshop.noFunds);
  else say(r.error ?? T.err.generic);
  return false;
}

/* ----------------------------------------------------- Top compact shop HUD */

export function BookshopHud({
  view,
  role,
  net,
  say,
  onOpenUpgrades,
}: {
  view: BookshopView;
  role: Role;
  net: React.RefObject<NetClient | null>;
  say: (t: string) => void;
  onOpenUpgrades: () => void;
}) {
  const lv = shopLevel(view.served);
  const myHand = view.hands[role];
  const payingCount = view.customers.filter((c) => c.phase === "at_register").length;
  const waiting = view.customers.filter((c) => c.phase === "waiting" || c.phase === "browsing");

  return (
    <div className="pointer-events-none flex flex-col items-center gap-1">
      <div className="chip pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1 text-xs">
        <span className="pixel-font flex items-center gap-1 text-sm text-[#ffe0a0]">
          <Icon name="book" size={14} />
          {T.bookshop.title}
        </span>
        <span className="bg-[#51427f]/80 px-1.5 py-0.5 text-[11px] font-bold text-[#ffd27a]">
          {T.bookshop.levelBadge(lv)}
        </span>
        <span className="flex items-center gap-1 font-bold text-[#9be8b8]">
          <Icon name="cash" size={13} />
          {formatDT(view.cash)}
        </span>
        <span className="hidden text-[#fff3e0]/75 sm:inline">{T.bookshop.servedLabel(view.served)}</span>
        <button
          className={`btn btn-sm !min-h-7 !px-2 !text-xs ${view.open ? "btn-on" : ""}`}
          onClick={() =>
            void sendShop(net, say, { type: "toggle_open" }, () =>
              say(view.open ? T.bookshop.restToast : T.bookshop.openToast),
            )
          }
        >
          {view.open ? T.bookshop.open : T.bookshop.rest}
        </button>
        <button className="btn btn-gold btn-sm !min-h-7 !px-2 !text-xs" onClick={onOpenUpgrades}>
          <Icon name="upgrade" size={12} />
          {T.bookshop.upgradesOpen}
        </button>
      </div>

      {/* Live compact order strip showing active customers & carried item */}
      <div className="flex flex-wrap items-center justify-center gap-1">
        {view.customers
          .filter((c) => c.phase !== "happy_leaving")
          .slice(0, 3)
          .map((c) => {
            const def = CUSTOMER_BY_ID[c.defId];
            if (!def) return null;
            const stage =
              c.phase === "at_register"
                ? T.bookshop.orderCard.paying
                : c.phase === "waiting"
                  ? T.bookshop.orderCard.waiting
                  : T.bookshop.orderCard.browsing;
            return (
              <div
                key={c.id}
                className="chip flex items-center gap-1 px-1.5 py-0.5 text-[11px]"
                style={{
                  boxShadow:
                    c.phase === "at_register"
                      ? "0 0 0 2px #ffd27a"
                      : "0 0 0 1px #51427f",
                }}
              >
                <span className="font-bold text-[#ffe6c4]">{def.name}</span>
                {c.items.map((id, i) => (
                  <Icon key={`${id}-${i}`} name={ITEM_ICON[ITEM_BY_ID[id].icon]} size={12} />
                ))}
                {c.wantWrap && <Icon name="ribbon" size={11} />}
                <span className={c.phase === "at_register" ? "text-[#ffd27a]" : "text-[#fff3e0]/70"}>
                  {stage}
                </span>
              </div>
            );
          })}
        {myHand && myHand.items.length > 0 && (
          <div className="chip flex items-center gap-1 px-2 py-0.5 text-[11px]" style={{ boxShadow: "0 0 0 2px #ff8fb4" }}>
            <span className="text-[#ffc4da]">{T.bookshop.holding}</span>
            {myHand.items.map((id, i) => (
              <Icon key={`${id}-${i}`} name={ITEM_ICON[ITEM_BY_ID[id].icon]} size={12} />
            ))}
            {myHand.wrapped && <Icon name="ribbon" size={11} />}
            <button
              className="ml-1 underline text-[#fff3e0]/80 hover:text-white pointer-events-auto"
              onClick={() => void sendShop(net, say, { type: "drop_hand" })}
            >
              {T.bookshop.clearHand}
            </button>
          </div>
        )}
        {payingCount === 0 && waiting.length === 0 && (
          <button
            className="btn btn-sm pointer-events-auto !min-h-6 !px-2 !text-[11px]"
            onClick={() => void sendShop(net, say, { type: "spawn_now" })}
          >
            <Icon name="bell" size={11} />
            {T.bookshop.orderCard.invite}
          </button>
        )}
      </div>
    </div>
  );
}

/* ----------------------------------------------------- Bookshelf & Stationery */

export function ShelfDock({
  spot,
  view,
  role,
  net,
  say,
  touch,
}: ShopActionProps & { spot: Extract<BookshopSpotId, "shelf-novel" | "shelf-poetry" | "shelf-journal" | "stationery"> }) {
  const shelfItems = ITEMS.filter((i) => i.source === spot);
  const myHand = view.hands[role];
  const needed = new Set(
    view.customers
      .filter((c) => c.phase === "waiting" || c.phase === "browsing" || c.phase === "entering")
      .flatMap((c) => c.items),
  );
  const unwelcomed = view.customers.find((c) => c.phase === "waiting" && !c.welcomed);

  return (
    <Dock title={T.bookshop.shelfNames[spot]} icon={ITEM_ICON[shelfItems[0].icon]}>
      <div className="flex flex-wrap justify-center gap-1">
        {shelfItems.map((item, idx) => {
          const wanted = needed.has(item.id) && !(myHand?.items.includes(item.id) ?? false);
          return (
            <button
              key={item.id}
              className={`btn ${wanted ? "btn-primary" : ""}`}
              data-primary={idx === 0 || wanted ? "" : undefined}
              onClick={() => {
                audio.play("pickup");
                void sendShop(net, say, { type: "pick", item: item.id });
              }}
            >
              <Icon name={ITEM_ICON[item.icon]} />
              <span>{item.name}</span>
              <span className="text-xs opacity-80">{formatDT(item.price)}</span>
              {(idx === 0 || wanted) && <KeyHint touch={touch} />}
            </button>
          );
        })}
      </div>
      {unwelcomed && (
        <button
          className="btn btn-gold btn-sm mt-1.5 w-full"
          onClick={() => void sendShop(net, say, { type: "welcome", customerId: unwelcomed.id })}
        >
          <Icon name="heart" size={14} />
          {T.bookshop.welcomeBtn(CUSTOMER_BY_ID[unwelcomed.defId]?.name ?? "")}
        </button>
      )}
    </Dock>
  );
}

/* ----------------------------------------------------- Gift-Wrapping Desk */

export function WrapDeskDock({ view, role, net, say, touch }: ShopActionProps) {
  const [bow, setBow] = useState<BowColor>("rose");
  const [taps, setTaps] = useState(0);
  const myHand = view.hands[role];
  const needTaps = 3;

  if (!myHand?.items.length) {
    return (
      <Dock title={T.bookshop.wrapTitle} icon="ribbon">
        <p className="text-xs text-[#ffeedd]/80">{T.bookshop.dropEmpty}</p>
      </Dock>
    );
  }
  if (myHand.wrapped) {
    return (
      <Dock title={T.bookshop.wrapTitle} icon="ribbon" gold>
        <p className="text-xs text-[#ffe0a0]">{T.bookshop.wrapDone}</p>
      </Dock>
    );
  }

  return (
    <Dock title={T.bookshop.wrapTitle} icon="ribbon" gold>
      <div className="mb-1.5 flex justify-center gap-1.5">
        {(["rose", "gold", "blue"] as BowColor[]).map((color) => (
          <button
            key={color}
            aria-pressed={bow === color}
            className="btn btn-sm !min-h-8 !px-2.5 !text-xs"
            style={{ boxShadow: bow === color ? `0 0 0 2px #fff3e0, inset 0 3px 0 0 ${BOW_SWATCH[color]}` : undefined }}
            onClick={() => setBow(color)}
          >
            <i className="inline-block h-2.5 w-2.5" style={{ background: BOW_SWATCH[color] }} />
            {T.bookshop.bows[color]}
          </button>
        ))}
      </div>
      <button
        className="btn btn-primary w-full !min-h-11 text-lg"
        data-primary=""
        onClick={() => {
          audio.play("wrap");
          const next = taps + 1;
          setTaps(next);
          if (next >= needTaps) {
            void sendShop(net, say, { type: "wrap", bow }, () => {
              setTaps(0);
              say(T.bookshop.wrapDone);
            });
          }
        }}
      >
        <Icon name="ribbon" />
        {T.bookshop.wrapBtn}
        <KeyHint touch={touch} />
      </button>
      <div className="pips mt-2">
        {Array.from({ length: needTaps }, (_, i) => (
          <i key={i} className={i < taps ? "on" : ""} />
        ))}
      </div>
      <p className="mt-1 text-xs text-[#ffeedd]/75">{T.bookshop.wrapHint}</p>
    </Dock>
  );
}

/* ----------------------------------------------------- Counter Drop-Off Pad */

export function DropCounterDock({ view, role, net, say, touch }: ShopActionProps) {
  const myHand = view.hands[role];
  const match = findMatchingCustomer(view, myHand);
  const unwelcomed = view.customers.find((c) => c.phase === "waiting" && !c.welcomed);

  if (match) {
    const name = CUSTOMER_BY_ID[match.defId]?.name ?? "";
    return (
      <Dock title={T.bookshop.title} icon="bell" gold>
        <button
          className="btn btn-primary w-full !min-h-12 text-lg"
          data-primary=""
          onClick={() =>
            void sendShop(net, say, { type: "serve", customerId: match.id }, () => {
              say(T.bookshop.droppedToast(name));
            })
          }
        >
          <Icon name="ribbon" />
          {T.bookshop.dropBtn(name)}
          <KeyHint touch={touch} />
        </button>
      </Dock>
    );
  }

  return (
    <Dock title={T.bookshop.title} icon="book">
      <p className="text-xs text-[#ffeedd]/80">
        {myHand?.items.length ? T.bookshop.dropWrong : T.bookshop.dropHint}
      </p>
      {unwelcomed && (
        <button
          className="btn btn-gold btn-sm mt-1.5 w-full"
          onClick={() => void sendShop(net, say, { type: "welcome", customerId: unwelcomed.id })}
        >
          {T.bookshop.welcomeBtn(CUSTOMER_BY_ID[unwelcomed.defId]?.name ?? "")}
        </button>
      )}
    </Dock>
  );
}

/* ----------------------------------------------------- Tactile Cash Register Drawer */

export function RegisterDock({ view, net, say, touch }: Omit<ShopActionProps, "role">) {
  const paying = view.customers
    .filter((c) => c.phase === "at_register")
    .sort((a, b) => a.slot - b.slot || a.phaseAt - b.phaseAt)[0];
  const [given, setGiven] = useTender(paying?.id);
  const arrived = useArrived(net, paying);
  const [hint, setHint] = useState(true);
  const [busy, setBusy] = useState(false);

  if (!paying) {
    return (
      <Dock title={T.bookshop.registerTitle} icon="cash">
        <p className="text-xs text-[#ffeedd]/75">{T.bookshop.registerIdle}</p>
      </Dock>
    );
  }

  const def = CUSTOMER_BY_ID[paying.defId];
  const expected = Math.max(0, paying.paid - paying.total);
  const isExact = given === expected;

  const submit = async () => {
    if (busy || !arrived) return;
    setBusy(true);
    await sendShop(net, say, { type: "checkout", customerId: paying.id, given }, (ev, amount) => {
      const gained = formatDT(amount ?? paying.total);
      setGiven(0);
      if (ev === "duplicate") say(M011.alreadySold);
      else if (ev === "exact") say(T.bookshop.exactToast(gained));
      else say(T.bookshop.closeToast(gained));
    });
    setBusy(false);
  };

  return (
    <section
      aria-label={T.bookshop.registerTitle}
      className="panel panel-gold rise pointer-events-auto w-[min(96vw,27rem)] px-3 py-2 text-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="pixel-font flex items-center gap-1.5 text-base text-[#ffe0a0]">
          <Icon name="cash" size={16} />
          {T.bookshop.registerWaiting(def?.name ?? "")}
        </h2>
        <button className="underline text-[#ffeedd]/75 hover:text-white" onClick={() => setHint((h) => !h)}>
          {hint ? T.bookshop.helperOn : T.bookshop.helperOff}
        </button>
      </div>

      {/* Receipt summary */}
      <div className="mt-1.5 grid grid-cols-3 gap-1 bg-[#18122f]/90 px-2 py-1.5 text-center">
        <div>
          <p className="text-[10px] text-[#fff3e0]/65">{T.bookshop.totalLabel}</p>
          <p className="pixel-font text-base text-[#fff3e0]">{formatDT(paying.total)}</p>
        </div>
        <div>
          <p className="text-[10px] text-[#fff3e0]/65">{T.bookshop.paidLabel}</p>
          <p className="pixel-font text-base text-[#9be8b8]">{formatDT(paying.paid)}</p>
        </div>
        <div>
          <p className="text-[10px] text-[#fff3e0]/65">{hint ? T.bookshop.changeDue : T.bookshop.givenLabel}</p>
          <p className="pixel-font text-base text-[#ffd27a]">{hint ? formatDT(expected) : formatDT(given)}</p>
        </div>
      </div>

      {/* Brass change tray readout */}
      <div className="mt-1.5 flex items-center justify-between bg-[#3b2920] px-2.5 py-1" style={{ boxShadow: "inset 0 2px 0 0 rgba(0,0,0,.3), 0 0 0 1px #c4924a" }}>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[#ffe0a0]">{T.bookshop.givenLabel}</span>
          <span className="pixel-font text-lg text-[#fff8ea]">{formatDT(given)}</span>
          {isExact && (
            <span className="bg-[#52a672] px-1.5 py-0.5 text-[10px] font-bold text-white">
              {T.bookshop.exactBadge}
            </span>
          )}
        </div>
        <button
          className="text-[11px] underline text-[#ffd9a6] hover:text-white"
          onClick={() => setGiven(0)}
        >
          {T.bookshop.clearCoins}
        </button>
      </div>

      {/* Clickable Tunisian Dinar pixel notes & coins */}
      <div className="mt-1.5 grid grid-cols-5 gap-1">
        {DENOMS.map((v) => {
          const note = IS_NOTE(v);
          return (
            <button
              key={v}
              className="btn btn-sm !m-0 !min-h-8 !px-1 !text-xs"
              style={{
                background: note
                  ? v >= 50000 ? "#6a4f8e" : v >= 20000 ? "#b84f6e" : v >= 10000 ? "#2f6db0" : "#3b8a62"
                  : v >= 1000 ? "#c9963a" : "#8e94a8",
                color: "#fff8ea",
              }}
              onClick={() => {
                audio.play("coin");
                setGiven((g) => g + v);
              }}
            >
              {formatDenom(v)}
            </button>
          );
        })}
        <button
          className="btn btn-gold btn-sm !m-0 !min-h-8 !px-1 !text-xs"
          onClick={() => {
            audio.play("coin");
            setGiven(expected);
          }}
        >
          {T.bookshop.exactBadge}
        </button>
      </div>

      <button
        className="btn btn-primary mt-2 w-full !min-h-10 text-lg"
        data-primary=""
        disabled={busy || !arrived}
        onClick={() => void submit()}
      >
        <Icon name="bell" size={16} />
        {arrived ? T.bookshop.ringBell : M011.walking(def?.name ?? "")}
        <KeyHint touch={touch} />
      </button>
    </section>
  );
}

/* ----------------------------------------------------- Shop Cat Biscuit */

export function CatDock({ net, say, touch }: Pick<ShopActionProps, "net" | "say" | "touch">) {
  return (
    <Dock title={T.bookshop.petCat} icon="cat">
      <p className="text-xs text-[#ffeedd]/80">{T.bookshop.catStatus}</p>
      <button
        className="btn btn-primary mt-1.5 w-full"
        data-primary=""
        onClick={() => void sendShop(net, say, { type: "pet_cat" }, () => say(T.bookshop.catPurr))}
      >
        <Icon name="heart" />
        {T.bookshop.petCat}
        <KeyHint touch={touch} />
      </button>
    </Dock>
  );
}

/* ----------------------------------------------------- Shop Upgrades Modal */

export function UpgradesModal({
  view,
  net,
  say,
  onClose,
}: {
  view: BookshopView;
  net: React.RefObject<NetClient | null>;
  say: (t: string) => void;
  onClose: () => void;
}) {
  const lv = shopLevel(view.served);
  const title = LEVEL_TITLES[lv - 1] ?? LEVEL_TITLES[0];
  const next = nextLevelAt(view.served);

  return (
    <Modal title={T.bookshop.upgradesTitle} icon="upgrade" onClose={onClose}>
      <div className="mb-2 bg-[#18122f] px-3 py-1.5 text-center">
        <p className="pixel-font text-base text-[#ffe0a0]">{T.bookshop.levelLabel(lv, title)}</p>
        <p className="text-xs font-bold text-[#9be8b8]">
          {`${T.bookshop.treasuryLabel}: ${formatDT(view.cash)}`}
        </p>
        <p className="text-[11px] text-[#fff3e0]/75">
          {next !== null ? T.bookshop.nextLevel(next - view.served) : T.bookshop.maxLevel}
        </p>
      </div>

      <ul className="space-y-1.5">
        {UPGRADES.map((u) => {
          const owned = view.upgrades.includes(u.id);
          const canAfford = view.cash >= u.cost;
          return (
            <li
              key={u.id}
              className="flex items-center justify-between gap-2 bg-[#1c1638] px-2.5 py-1.5"
              style={{ boxShadow: owned ? "inset 3px 0 0 0 #52a672" : "inset 3px 0 0 0 #c4924a" }}
            >
              <div className="min-w-0 text-left">
                <p className="pixel-font text-base text-[#ffe6c4]">{u.name}</p>
                <p className="text-[11px] text-[#ffb0cf]">{u.tn}</p>
                <p className="text-xs text-[#fff3e0]/75">{u.effect}</p>
              </div>
              {owned ? (
                <span className="shrink-0 bg-[#52a672] px-2 py-1 text-xs font-bold text-white">
                  {T.bookshop.ownedBadge}
                </span>
              ) : (
                <button
                  className="btn btn-gold btn-sm shrink-0"
                  disabled={!canAfford}
                  onClick={() =>
                    void sendShop(net, say, { type: "buy_upgrade", id: u.id }, () =>
                      say(T.bookshop.boughtToast(u.name)),
                    )
                  }
                >
                  {T.bookshop.buyBtn(formatDT(u.cost))}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}

/* ----------------------------------------------------- Personal Surprise Letter for Maram */

export function MaramNoteModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={T.bookshop.noteTitle} icon="note" onClose={onClose}>
      <article
        className="popin bg-[#fff8ea] p-5 text-left text-[#3a2a55]"
        style={{ boxShadow: "0 0 0 3px #d9a24c, 0 0 0 6px #fff8ea", margin: 6 }}
      >
        <div className="space-y-3 text-sm leading-relaxed">
          {T.bookshop.noteLines.map((line, i) => (
            <p key={i} className={i === 0 ? "pixel-font text-xl text-[#b8436c]" : ""}>
              {line}
            </p>
          ))}
        </div>
        <p className="pixel-font mt-4 text-right text-lg text-[#b8436c]">{T.bookshop.noteSign}</p>
      </article>
      <button className="btn btn-primary mt-3 w-full" onClick={onClose}>
        <Icon name="heart" />
        {T.bookshop.noteClose}
      </button>
    </Modal>
  );
}

/* ----------------------------------------------------- Ledger summary for Kteb el Jzira */

export function BookshopLedgerSection({ view }: { view: BookshopView }) {
  return (
    <div className="mt-3 border-t border-[#d9a24c]/50 pt-3">
      <p className="pixel-font mb-1 text-base text-[#b8436c]">{T.bookshop.stats.title}</p>
      <p>{T.bookshop.stats.served(view.served)}</p>
      <p>{T.bookshop.stats.earned(formatDT(view.earned))}</p>
      <p>{T.bookshop.stats.streak(view.bestStreak)}</p>
      <p>{T.bookshop.stats.bestTip(formatDT(view.bestTip))}</p>
      <p>{T.bookshop.stats.upgrades(view.upgrades.length, UPGRADES.length)}</p>
    </div>
  );
}
