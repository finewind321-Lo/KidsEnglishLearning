function doGet(e) {
  const pageMap = {
    EngL1: "EngL1",
    EngL2: "EngL2"
  };

  const requested = e && e.parameter && e.parameter.page ? e.parameter.page : "EngL1";
  const targetFile = pageMap[requested] || "EngL1";
  const baseUrl = ScriptApp.getService().getUrl();

  const template = HtmlService.createTemplateFromFile(targetFile);
  template.baseUrl = baseUrl;
  template.currentPage = targetFile;

  return template
    .evaluate()
    .setTitle("聽說讀寫四維英文訓練")
    .addMetaTag("viewport", "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no");
}