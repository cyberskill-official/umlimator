package com.umlimator

import com.intellij.openapi.Disposable
import com.intellij.openapi.application.ApplicationManager
import com.intellij.openapi.editor.Document
import com.intellij.openapi.fileEditor.FileDocumentManager
import com.intellij.openapi.fileEditor.FileEditorManager
import com.intellij.openapi.fileEditor.FileEditorManagerEvent
import com.intellij.openapi.fileEditor.FileEditorManagerListener
import com.intellij.openapi.fileEditor.OpenFileDescriptor
import com.intellij.openapi.project.DumbAware
import com.intellij.openapi.project.Project
import com.intellij.openapi.util.Disposer
import com.intellij.openapi.vfs.VirtualFile
import com.intellij.openapi.vfs.VirtualFileManager
import com.intellij.openapi.vfs.newvfs.BulkFileListener
import com.intellij.openapi.vfs.newvfs.events.VFileContentChangeEvent
import com.intellij.openapi.vfs.newvfs.events.VFileEvent
import com.intellij.openapi.wm.ToolWindow
import com.intellij.openapi.wm.ToolWindowFactory
import com.intellij.ui.content.ContentFactory
import com.intellij.ui.jcef.JBCefApp
import com.intellij.ui.jcef.JBCefBrowser
import com.intellij.ui.jcef.JBCefJSQuery
import java.awt.BorderLayout
import java.nio.charset.StandardCharsets
import java.security.SecureRandom
import java.util.Base64
import javax.swing.JLabel
import javax.swing.JPanel
import javax.swing.SwingConstants

class UmlimatorToolWindowFactory : ToolWindowFactory, DumbAware {

    override fun createToolWindowContent(project: Project, toolWindow: ToolWindow) {
        val panel = UmlimatorPreviewPanel(project)
        val content = ContentFactory.getInstance().createContent(panel, "Diagram", false)
        Disposer.register(content, panel)
        toolWindow.contentManager.addContent(content)
    }

    private class UmlimatorPreviewPanel(private val project: Project) : JPanel(BorderLayout()), Disposable {
        private val browser: JBCefBrowser? = if (JBCefApp.isSupported()) JBCefBrowser() else null
        private val clickToSourceQuery: JBCefJSQuery? = browser?.let { JBCefJSQuery.create(it) }
        private val secureRandom = SecureRandom()
        private var currentFile: VirtualFile? = null

        private fun createNonce(): String {
            val bytes = ByteArray(16)
            secureRandom.nextBytes(bytes)
            return Base64.getEncoder().encodeToString(bytes)
        }

        init {
            if (browser != null && clickToSourceQuery != null) {
                clickToSourceQuery.addHandler { nodeId ->
                    navigateToNode(nodeId)
                    null
                }
                add(browser.component, BorderLayout.CENTER)
                registerListeners()
                loadActiveFile()
            } else {
                add(
                    JLabel("JCEF is not available in this IDE runtime.", SwingConstants.CENTER),
                    BorderLayout.CENTER
                )
            }
        }

        private fun isUmlimatorFile(file: VirtualFile?): Boolean {
            if (file == null || file.isDirectory) return false
            val name = file.name.lowercase()
            return name.endsWith(".umlimator") || name.endsWith(".umlimator.json") || name == "umlimator.json"
        }

        private fun loadActiveFile() {
            val selected = FileEditorManager.getInstance(project).selectedFiles.firstOrNull { isUmlimatorFile(it) }
            if (selected != null) {
                renderFile(selected)
            } else {
                browser?.loadHTML(buildOfflineHtml("{\"nodes\":[],\"views\":[]}", clickToSourceQuery))
            }
        }

        private fun renderFile(file: VirtualFile) {
            currentFile = file
            val doc: Document? = FileDocumentManager.getInstance().getDocument(file)
            val text = doc?.text ?: String(file.contentsToByteArray(), StandardCharsets.UTF_8)
            browser?.loadHTML(buildOfflineHtml(text, clickToSourceQuery))
        }

        private fun navigateToNode(nodeId: String) {
            val file = currentFile ?: return
            ApplicationManager.getApplication().invokeLater {
                val doc = FileDocumentManager.getInstance().getDocument(file) ?: return@invokeLater
                val text = doc.text
                val needle = "\"id\""
                var idx = text.indexOf(needle)
                var offset = 0
                while (idx >= 0) {
                    val colon = text.indexOf(':', idx + needle.length)
                    val q1 = if (colon >= 0) text.indexOf('"', colon + 1) else -1
                    val q2 = if (q1 >= 0) text.indexOf('"', q1 + 1) else -1
                    if (q1 >= 0 && q2 > q1 && text.substring(q1 + 1, q2) == nodeId) {
                        offset = idx
                        break
                    }
                    idx = text.indexOf(needle, idx + needle.length)
                }
                OpenFileDescriptor(project, file, offset).navigate(true)
            }
        }

        private fun registerListeners() {
            val bus = project.messageBus.connect(this)

            bus.subscribe(FileEditorManagerListener.FILE_EDITOR_MANAGER, object : FileEditorManagerListener {
                override fun selectionChanged(event: FileEditorManagerEvent) {
                    val file = event.newFile
                    if (isUmlimatorFile(file)) {
                        renderFile(file!!)
                    }
                }
            })

            bus.subscribe(VirtualFileManager.VFS_CHANGES, object : BulkFileListener {
                override fun after(events: List<VFileEvent>) {
                    val target = currentFile ?: return
                    val changed = events.any { it is VFileContentChangeEvent && it.file == target }
                    if (changed) {
                        ApplicationManager.getApplication().invokeLater {
                            if (!project.isDisposed) renderFile(target)
                        }
                    }
                }
            })
        }

        private fun buildOfflineHtml(modelJson: String, query: JBCefJSQuery?): String {
            val nonce = createNonce()
            val safeJson = modelJson
                .replace("<", "\\u003c")
                .replace(">", "\\u003e")
                .replace("\u2028", "\\u2028")
                .replace("\u2029", "\\u2029")
            val callbackJs = query?.inject("id") ?: ""
            return """
                <!DOCTYPE html>
                <html lang="en">
                <head>
                  <meta charset="UTF-8" />
                  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-$nonce'; script-src 'nonce-$nonce'; img-src data:; connect-src 'none';" />
                  <style nonce="$nonce">
                    html, body { margin: 0; padding: 0; width: 100%; height: 100%; font-family: system-ui, sans-serif; background: #0f172a; color: #e2e8f0; }
                    header { padding: 8px 12px; border-bottom: 1px solid #334155; font-size: 12px; display: flex; gap: 8px; align-items: center; }
                    main { padding: 12px; overflow: auto; height: calc(100% - 40px); }
                    .node { cursor: pointer; }
                    .node rect { fill: #1e293b; stroke: #475569; stroke-width: 1.5; }
                    .node:hover rect { stroke: #38bdf8; }
                    .node text { fill: #f8fafc; font-size: 12px; }
                    .edge { stroke: #64748b; stroke-width: 1.5; fill: none; }
                  </style>
                </head>
                <body>
                  <header><strong>Umlimator Preview</strong><span id="meta"></span></header>
                  <main id="stage"></main>
                  <script type="application/json" id="umlimator-model-data">$safeJson</script>
                  <script nonce="$nonce">
                    const SVG_NS = 'http://www.w3.org/2000/svg';
                    const stage = document.getElementById('stage');
                    const meta = document.getElementById('meta');
                    let model = null;
                    try {
                      model = JSON.parse(document.getElementById('umlimator-model-data').textContent || '{}');
                    } catch {
                      model = null;
                    }
                    const views = Array.isArray(model && model.views) ? model.views : [];
                    const view = views.find(v => v && v.id === model.root) || views[0];
                    if (!view) {
                      stage.textContent = 'Open a valid .umlimator.json file to preview.';
                    } else {
                      meta.textContent = String(view.title || view.id || '') + ' (' + String(view.diagram || 'map') + ')';
                      const byId = Object.create(null);
                      for (const n of (Array.isArray(model.nodes) ? model.nodes : [])) {
                        if (n && typeof n.id === 'string') byId[n.id] = n;
                      }
                      const ids = (Array.isArray(view.nodeIds) ? view.nodeIds : []).filter(id => Object.prototype.hasOwnProperty.call(byId, id));
                      const cols = Math.max(1, Math.ceil(Math.sqrt(ids.length)));
                      const pos = Object.create(null);
                      const w = Math.max(360, cols * 190 + 64);
                      const h = Math.max(220, Math.ceil(ids.length / cols) * 96 + 64);

                      const svgEl = document.createElementNS(SVG_NS, 'svg');
                      svgEl.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
                      svgEl.setAttribute('width', String(w));
                      svgEl.setAttribute('height', String(h));

                      const nodeGroups = [];
                      ids.forEach((id, idx) => {
                        const x = 32 + (idx % cols) * 190;
                        const y = 32 + Math.floor(idx / cols) * 96;
                        pos[id] = { x: x + 75, y: y + 26 };

                        const g = document.createElementNS(SVG_NS, 'g');
                        g.setAttribute('class', 'node');
                        g.setAttribute('data-id', id);

                        const rect = document.createElementNS(SVG_NS, 'rect');
                        rect.setAttribute('x', String(x));
                        rect.setAttribute('y', String(y));
                        rect.setAttribute('width', '150');
                        rect.setAttribute('height', '52');
                        rect.setAttribute('rx', '8');

                        const text = document.createElementNS(SVG_NS, 'text');
                        text.setAttribute('x', String(x + 75));
                        text.setAttribute('y', String(y + 30));
                        text.setAttribute('text-anchor', 'middle');
                        text.textContent = String(byId[id].label || id);

                        g.appendChild(rect);
                        g.appendChild(text);
                        g.addEventListener('click', () => {
                          $callbackJs
                        });
                        nodeGroups.push(g);
                      });

                      for (const e of (Array.isArray(model.edges) ? model.edges : [])) {
                        if (!e || !pos[e.from] || !pos[e.to]) continue;
                        const line = document.createElementNS(SVG_NS, 'line');
                        line.setAttribute('class', 'edge');
                        line.setAttribute('x1', String(pos[e.from].x));
                        line.setAttribute('y1', String(pos[e.from].y));
                        line.setAttribute('x2', String(pos[e.to].x));
                        line.setAttribute('y2', String(pos[e.to].y));
                        svgEl.appendChild(line);
                      }

                      for (const g of nodeGroups) svgEl.appendChild(g);
                      stage.replaceChildren(svgEl);
                    }
                  </script>
                </body>
                </html>
            """.trimIndent()
        }

        override fun dispose() {
            clickToSourceQuery?.dispose()
            browser?.dispose()
        }
    }
}
