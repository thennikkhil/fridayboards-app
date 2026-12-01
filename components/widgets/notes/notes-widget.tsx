"use client"

import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react"
import { EditorContent, useEditor, useEditorState } from "@tiptap/react"
import { Extension } from "@tiptap/core"
import StarterKit from "@tiptap/starter-kit"
import { TaskItem, TaskList } from "@tiptap/extension-list"
import { Placeholder } from "@tiptap/extensions"
import Highlight from "@tiptap/extension-highlight"
import FontFamily from "@tiptap/extension-font-family"
import { Color, TextStyle } from "@tiptap/extension-text-style"
import TextAlign from "@tiptap/extension-text-align"
import { useLiveblocksExtension } from "@liveblocks/react-tiptap"
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Ellipsis,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Redo2,
  Strikethrough,
  Type,
  Underline as UnderlineIcon,
  Undo2,
} from "lucide-react"
import type { WidgetProps } from "../registry"
import { notesLayout } from "./notes-layout"
import {
  getSlashMenuPosition,
  SlashCommand,
  type SlashBridge,
  type SlashItem,
} from "./slash-command"
import type { SuggestionProps } from "@tiptap/suggestion"
import "@liveblocks/react-tiptap/styles.css"
import "./notes.css"

declare module "@tiptap/extension-text-style" {
  interface TextStyleAttributes {
    fontSize?: string | null
  }
}

const FontSize = Extension.create({
  name: "fontSize",
  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (element) => element.dataset.notesFontSize || element.style.fontSize || null,
            renderHTML: ({ fontSize }) => {
              if (!fontSize) return {}
              const pixels = /^(\d+(?:\.\d+)?)px$/.exec(fontSize)
              return pixels
                ? {
                    "data-notes-font-size": fontSize,
                    style: `font-size: calc(${pixels[1]} * var(--notes-text-unit, 1px))`,
                  }
                : { style: `font-size: ${fontSize}` }
            },
          },
        },
      },
    ]
  },
})

const FONT_FAMILIES = [
  { label: "Default", value: "" },
  { label: "Sans serif", value: "Arial, sans-serif" },
  { label: "Serif", value: "Georgia, serif" },
  { label: "Monospace", value: "ui-monospace, monospace" },
  { label: "Handwritten", value: "cursive" },
]

const FONT_SIZES = ["12px", "14px", "16px", "18px", "24px", "32px", "48px"]

type MenuState = SuggestionProps<SlashItem> | null

export function NotesWidget({ widgetId, scale, width, height, isLocked }: WidgetProps) {
  const rootRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const formatsId = useId()
  const [formatting, setFormatting] = useState<"type" | "more" | null>(null)
  const [menu, setMenu] = useState<MenuState>(null)
  const [index, setIndex] = useState(0)
  const menuRef = useRef<MenuState>(null)
  const indexRef = useRef(0)
  menuRef.current = menu
  indexRef.current = index

  const bridge = useMemo<SlashBridge>(
    () => ({
      onStart: (props) => {
        setIndex(0)
        setMenu(props)
      },
      onUpdate: (props) => {
        setIndex(0)
        setMenu(props)
      },
      onExit: () => setMenu(null),
      onKeyDown: ({ event }) => {
        const currentMenu = menuRef.current
        if (!currentMenu || currentMenu.items.length === 0) return false
        if (event.key === "ArrowDown") {
          setIndex((current) => (current + 1) % currentMenu.items.length)
          return true
        }
        if (event.key === "ArrowUp") {
          setIndex((current) => (current - 1 + currentMenu.items.length) % currentMenu.items.length)
          return true
        }
        if (event.key === "Enter") {
          currentMenu.command(currentMenu.items[indexRef.current])
          return true
        }
        if (event.key === "Escape") {
          setMenu(null)
          return true
        }
        return false
      },
    }),
    [],
  )

  const liveblocks = useLiveblocksExtension({ field: `notes-${widgetId}` })
  const editor = useEditor({
    immediatelyRender: false,
    editable: !isLocked,
    extensions: [
      liveblocks,
      StarterKit.configure({ undoRedo: false }),
      TextStyle,
      FontFamily,
      Color,
      FontSize,
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      TaskList,
      TaskItem.configure({ nested: true }),
      Highlight,
      Placeholder.configure({ placeholder: "Type '/' for commands…" }),
      SlashCommand.configure({ bridge }),
    ],
    editorProps: { attributes: { class: "notes-prose", spellcheck: "true" } },
  })
  const editorState = useEditorState({
    editor,
    selector: ({ editor: currentEditor }) => {
      if (!currentEditor) return null
      return {
        bold: currentEditor.isActive("bold"),
        italic: currentEditor.isActive("italic"),
        underline: currentEditor.isActive("underline"),
        strike: currentEditor.isActive("strike"),
        highlight: currentEditor.isActive("highlight"),
        bulletList: currentEditor.isActive("bulletList"),
        orderedList: currentEditor.isActive("orderedList"),
        align:
          currentEditor.getAttributes("heading").textAlign ??
          currentEditor.getAttributes("paragraph").textAlign ??
          "left",
        fontFamily: currentEditor.getAttributes("textStyle").fontFamily ?? "",
        fontSize: currentEditor.getAttributes("textStyle").fontSize ?? "",
        color: currentEditor.getAttributes("textStyle").color ?? "#24231f",
        heading: [1, 2, 3].find((level) => currentEditor.isActive("heading", { level })) ?? 0,
        canUndo: currentEditor.can().undo(),
        canRedo: currentEditor.can().redo(),
      }
    },
  })

  useEffect(() => {
    editor?.setEditable(!isLocked)
  }, [editor, isLocked])

  useEffect(() => {
    if (!formatting) return
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Element &&
        rootRef.current?.contains(event.target) &&
        event.target.closest(".notes-toolbar")
      )
        return
      setFormatting(null)
    }
    document.addEventListener("pointerdown", dismiss, true)
    return () => document.removeEventListener("pointerdown", dismiss, true)
  }, [formatting])

  const { toolbarSize, textSize } = notesLayout(width, height, scale)

  return (
    <div
      ref={rootRef}
      data-canvas-ignore=""
      className="notes-editor-root"
      style={
        {
          "--notes-ui-size": `${toolbarSize}px`,
          "--notes-text-unit": `${textSize / 16}px`,
          "--notes-popover-height": `${Math.max(0, height - toolbarSize * 4)}px`,
        } as CSSProperties
      }
      onWheel={(event) => event.stopPropagation()}
      onKeyDownCapture={(event) => {
        if (event.key !== "Escape" || !formatting) return
        event.preventDefault()
        event.stopPropagation()
        setFormatting(null)
      }}
    >
      <div className="notes-toolbar" role="toolbar" aria-label="Note formatting">
        <ToolbarButton
          label="Text style and font"
          expanded={formatting === "type"}
          controls={formatsId}
          disabled={!editor || isLocked}
          onClick={() => setFormatting(formatting === "type" ? null : "type")}
        >
          <Type />
        </ToolbarButton>
        {formatting === "type" && !isLocked && (
          <div
            id={formatsId}
            className="notes-toolbar-popover notes-typography"
            role="group"
            aria-label="Typography"
          >
            <label>
              Text style
              <select
                aria-label="Text style"
                title="Text style"
                value={editorState?.heading ?? 0}
                disabled={!editor || isLocked}
                onChange={(event) => {
                  const level = Number(event.target.value)
                  if (level === 0) editor?.chain().focus().setParagraph().run()
                  else
                    editor
                      ?.chain()
                      .focus()
                      .setHeading({ level: level as 1 | 2 | 3 })
                      .run()
                }}
              >
                <option value={0}>Paragraph</option>
                <option value={1}>Heading 1</option>
                <option value={2}>Heading 2</option>
                <option value={3}>Heading 3</option>
              </select>
            </label>
            <label>
              Font family
              <select
                aria-label="Font family"
                title="Font family"
                value={editorState?.fontFamily ?? ""}
                disabled={!editor || isLocked}
                onChange={(event) => {
                  const fontFamily = event.target.value
                  const chain = editor?.chain().focus()
                  if (!chain) return
                  if (fontFamily) chain.setFontFamily(fontFamily).run()
                  else chain.unsetFontFamily().run()
                }}
              >
                {FONT_FAMILIES.map((font) => (
                  <option key={font.label} value={font.value}>
                    {font.label}
                  </option>
                ))}
                {editorState?.fontFamily &&
                  !FONT_FAMILIES.some((font) => font.value === editorState.fontFamily) && (
                    <option value={editorState.fontFamily}>{editorState.fontFamily}</option>
                  )}
              </select>
            </label>
            <label>
              Font size
              <select
                aria-label="Font size"
                title="Font size"
                value={editorState?.fontSize ?? ""}
                disabled={!editor || isLocked}
                onChange={(event) => {
                  editor
                    ?.chain()
                    .focus()
                    .setMark("textStyle", { fontSize: event.target.value || null })
                    .removeEmptyTextStyle()
                    .run()
                }}
              >
                <option value="">Default</option>
                {editorState?.fontSize && !FONT_SIZES.includes(editorState.fontSize) && (
                  <option value={editorState.fontSize}>{editorState.fontSize}</option>
                )}
                {FONT_SIZES.map((fontSize) => (
                  <option key={fontSize} value={fontSize}>
                    {fontSize}
                  </option>
                ))}
              </select>
            </label>
          </div>
        )}
        <div className="notes-toolbar-group" role="group" aria-label="Text formatting">
          <ToolbarButton
            label="Bold"
            active={editorState?.bold}
            disabled={!editor || isLocked}
            onClick={() => editor?.chain().focus().toggleBold().run()}
          >
            <Bold />
          </ToolbarButton>
          <ToolbarButton
            label="Italic"
            active={editorState?.italic}
            disabled={!editor || isLocked}
            onClick={() => editor?.chain().focus().toggleItalic().run()}
          >
            <Italic />
          </ToolbarButton>
          <ToolbarButton
            label="Underline"
            active={editorState?.underline}
            disabled={!editor || isLocked}
            onClick={() => editor?.chain().focus().toggleUnderline().run()}
          >
            <UnderlineIcon />
          </ToolbarButton>
        </div>
        <ToolbarButton
          label="More formatting"
          expanded={formatting === "more"}
          controls={formatsId}
          disabled={!editor || isLocked}
          onClick={() => setFormatting(formatting === "more" ? null : "more")}
        >
          <Ellipsis />
        </ToolbarButton>
        {formatting === "more" && !isLocked && (
          <div
            id={formatsId}
            className="notes-toolbar-popover"
            role="group"
            aria-label="More formatting options"
            onClick={(event) => {
              if (event.target instanceof Element && event.target.closest("button"))
                setFormatting(null)
            }}
          >
            <div className="notes-toolbar-group" role="group" aria-label="Text marks">
              <ToolbarButton
                label="Strikethrough"
                active={editorState?.strike}
                disabled={!editor || isLocked}
                onClick={() => editor?.chain().focus().toggleStrike().run()}
              >
                <Strikethrough />
              </ToolbarButton>
              <label className="notes-color-control" title="Text color">
                <span className="sr-only">Text color</span>
                <input
                  type="color"
                  aria-label="Text color"
                  value={editorState?.color ?? "#24231f"}
                  disabled={!editor || isLocked}
                  onChange={(event) => editor?.chain().focus().setColor(event.target.value).run()}
                />
              </label>
              <ToolbarButton
                label="Highlight"
                active={editorState?.highlight}
                disabled={!editor || isLocked}
                onClick={() => editor?.chain().focus().toggleHighlight().run()}
              >
                <Highlighter />
              </ToolbarButton>
            </div>
            <div className="notes-toolbar-group" role="group" aria-label="Alignment and lists">
              <ToolbarButton
                label="Align left"
                active={editorState?.align === "left"}
                disabled={!editor || isLocked}
                onClick={() => editor?.chain().focus().setTextAlign("left").run()}
              >
                <AlignLeft />
              </ToolbarButton>
              <ToolbarButton
                label="Align center"
                active={editorState?.align === "center"}
                disabled={!editor || isLocked}
                onClick={() => editor?.chain().focus().setTextAlign("center").run()}
              >
                <AlignCenter />
              </ToolbarButton>
              <ToolbarButton
                label="Align right"
                active={editorState?.align === "right"}
                disabled={!editor || isLocked}
                onClick={() => editor?.chain().focus().setTextAlign("right").run()}
              >
                <AlignRight />
              </ToolbarButton>
              <ToolbarButton
                label="Bulleted list"
                active={editorState?.bulletList}
                disabled={!editor || isLocked}
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
              >
                <List />
              </ToolbarButton>
              <ToolbarButton
                label="Numbered list"
                active={editorState?.orderedList}
                disabled={!editor || isLocked}
                onClick={() => editor?.chain().focus().toggleOrderedList().run()}
              >
                <ListOrdered />
              </ToolbarButton>
            </div>
          </div>
        )}
        <div className="notes-toolbar-group" role="group" aria-label="Edit history">
          <ToolbarButton
            label="Undo"
            disabled={!editor || isLocked || !editorState?.canUndo}
            onClick={() => editor?.chain().focus().undo().run()}
          >
            <Undo2 />
          </ToolbarButton>
          <ToolbarButton
            label="Redo"
            disabled={!editor || isLocked || !editorState?.canRedo}
            onClick={() => editor?.chain().focus().redo().run()}
          >
            <Redo2 />
          </ToolbarButton>
        </div>
      </div>
      <EditorContent ref={contentRef} editor={editor} className="notes-editor-content" />
      {!formatting && menu && menu.items.length > 0 && (
        <NotesSlashMenu
          menu={menu}
          index={index}
          setIndex={setIndex}
          rootRef={rootRef}
          contentRef={contentRef}
          scale={scale}
        />
      )}
    </div>
  )
}

function NotesSlashMenu({
  menu,
  index,
  setIndex,
  rootRef,
  contentRef,
  scale,
}: {
  menu: SuggestionProps<SlashItem>
  index: number
  setIndex: (index: number) => void
  rootRef: RefObject<HTMLDivElement | null>
  contentRef: RefObject<HTMLDivElement | null>
  scale: number
}) {
  const menuRef = useRef<HTMLUListElement>(null)

  useLayoutEffect(() => {
    const root = rootRef.current
    const content = contentRef.current
    const popup = menuRef.current
    if (!root || !content || !popup) return
    const place = () => {
      const anchor = menu.clientRect?.()
      const box = root.getBoundingClientRect()
      const position =
        anchor &&
        getSlashMenuPosition({
          width: root.clientWidth,
          bottom: root.clientHeight,
          top: (content.getBoundingClientRect().top - box.top) / scale,
          menuWidth: popup.offsetWidth,
          menuHeight: popup.scrollHeight + popup.offsetHeight - popup.clientHeight,
          anchor: {
            x: (anchor.left - box.left) / scale,
            top: (anchor.top - box.top) / scale,
            bottom: (anchor.bottom - box.top) / scale,
          },
        })
      popup.style.visibility = position ? "visible" : "hidden"
      if (!position) return
      popup.style.left = `${position.left}px`
      popup.style.top = `${position.top}px`
      popup.style.maxHeight = `${position.maxHeight}px`
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(root)
    observer.observe(content)
    content.addEventListener("scroll", place, { passive: true })
    return () => {
      observer.disconnect()
      content.removeEventListener("scroll", place)
    }
  }, [menu, rootRef, contentRef, scale])

  useLayoutEffect(() => {
    const popup = menuRef.current
    const option = popup?.children[index]
    if (!popup || !(option instanceof HTMLElement)) return
    if (option.offsetTop < popup.scrollTop) popup.scrollTop = option.offsetTop
    else if (option.offsetTop + option.offsetHeight > popup.scrollTop + popup.clientHeight) {
      popup.scrollTop = option.offsetTop + option.offsetHeight - popup.clientHeight
    }
  }, [index, menu])

  return (
    <ul ref={menuRef} role="listbox" aria-label="Note commands" className="notes-slash-menu">
      {menu.items.map((item, itemIndex) => (
        <li
          key={item.title}
          role="option"
          aria-selected={itemIndex === index}
          onMouseEnter={() => setIndex(itemIndex)}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => menu.command(item)}
          className={`notes-slash-option${itemIndex === index ? " is-active" : ""}`}
        >
          <span className="notes-slash-title">{item.title}</span>
          <span className="notes-slash-hint">{item.hint}</span>
        </li>
      ))}
    </ul>
  )
}

function ToolbarButton({
  label,
  active,
  expanded,
  controls,
  disabled = false,
  onClick,
  children,
}: {
  label: string
  active?: boolean | null
  expanded?: boolean
  controls?: string
  disabled?: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active ?? undefined}
      aria-expanded={expanded}
      aria-controls={expanded ? controls : undefined}
      title={label}
      disabled={disabled}
      className={`notes-toolbar-button${active || expanded ? " is-active" : ""}`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
