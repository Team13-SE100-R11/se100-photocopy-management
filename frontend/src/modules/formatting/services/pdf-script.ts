/** Chạy nguyên văn trong sandbox: mở bằng LibreOffice, cập nhật mục lục để có số trang rồi xuất PDF. */
export const PDF_SCRIPT = `import os, subprocess, time, uno
from com.sun.star.beans import PropertyValue

def prop(name, value):
    p = PropertyValue()
    p.Name, p.Value = name, value
    return p

source = os.path.join(os.environ["INPUT_DIR"], "input.docx")
target = os.path.join(os.environ["OUTPUT_DIR"], "output.pdf")
env = dict(os.environ, HOME="/tmp", SAL_USE_VCLPLUGIN="svp")
office = subprocess.Popen(["soffice", "--headless", "--norestore", "--accept=pipe,name=pdf;urp"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    local = uno.getComponentContext()
    resolver = local.ServiceManager.createInstanceWithContext("com.sun.star.bridge.UnoUrlResolver", local)
    for attempt in range(60):
        try:
            context = resolver.resolve("uno:pipe,name=pdf;urp;StarOffice.ComponentContext")
            break
        except Exception:
            time.sleep(0.5)
    desktop = context.ServiceManager.createInstanceWithContext("com.sun.star.frame.Desktop", context)
    document = desktop.loadComponentFromURL(uno.systemPathToFileUrl(source), "_blank", 0, (prop("Hidden", True),))
    indexes = document.getDocumentIndexes()
    for i in range(indexes.getCount()):
        indexes.getByIndex(i).update()
    document.storeToURL(uno.systemPathToFileUrl(target), (prop("FilterName", "writer_pdf_Export"),))
    document.close(True)
    print("OK", os.path.getsize(target))
finally:
    office.kill()
`;
