import com.aventstack.extentreports.*;
import com.aventstack.extentreports.reporter.ExtentSparkReporter;
import com.google.gson.*;
import java.nio.file.*;
import java.time.Duration;
import java.util.*;
import org.openqa.selenium.*;
import org.openqa.selenium.chrome.*;
import org.openqa.selenium.support.ui.WebDriverWait;
import org.testng.TestNG;
import org.testng.annotations.Test;

/** A fixed runner. Browser input is data, never source or a command line. */
public final class Mission {
    static JsonObject check;
    static String outcome="Blocked", detail="Selenium did not complete";
    static final Gson gson=new Gson();
    // Vercel shares the isolated page with Selenium through the loopback DevTools endpoint.
    static void verifyHosted() throws Exception {
        String local="127.0.0.1:"+check.get("port").getAsInt();
        String target=check.get("url").getAsString();
        String type=check.get("check").getAsString();
        String expected=check.get("expected").getAsString();
        var origin=java.net.URI.create("http://"+local);
        try (var client=org.openqa.selenium.remote.http.HttpClient.Factory.createDefault().createClient(origin.toURL())) {
            var request=new org.openqa.selenium.remote.http.HttpRequest(org.openqa.selenium.remote.http.HttpMethod.GET,"/json/list");
            var pages=JsonParser.parseString(org.openqa.selenium.remote.http.Contents.string(client.execute(request))).getAsJsonArray();
            String ws=null;
            for (var entry:pages) {
                var tab=entry.getAsJsonObject();
                if ("page".equals(tab.get("type").getAsString()) && target.equals(tab.get("url").getAsString()))
                    ws=tab.get("webSocketDebuggerUrl").getAsString();
            }
            if(ws==null || !ws.startsWith("ws://"+local+"/devtools/page/")) throw new IllegalStateException("Page unavailable");
            try(var connection=new org.openqa.selenium.devtools.Connection(client,ws)){
                var command=new org.openqa.selenium.devtools.Command<Map>("Runtime.evaluate",Map.of(
                    "expression","[location.href,document.title,document.body?.innerText ?? '']","returnByValue",true),Map.class);
                long deadline=System.nanoTime()+Duration.ofSeconds(7).toNanos();
                do {
                    var response=connection.sendAndWait(null,command,Duration.ofSeconds(3));
                    var fields=(java.util.List<?>)((Map<?,?>)response.get("result")).get("value");
                    if(!target.equals(fields.get(0))) throw new IllegalStateException("Page changed");
                    String text=(String)fields.get(2);
                    boolean ok=switch(type){
                        case "load" -> !text.isBlank();
                        case "title" -> ((String)fields.get(1)).contains(expected);
                        case "text" -> text.contains(expected);
                        default -> throw new IllegalArgumentException("Unsupported assertion");
                    };
                    if(ok){
                        outcome="Passed";
                        detail="Selenium DevTools verified "+type;
                        return;
                    }
                    Thread.sleep(250);
                } while(System.nanoTime()<deadline);
                outcome="Failed";
                detail="Expected "+type+" observation missing";
                throw new AssertionError(detail);
            }
        }
    }

    @Test public void verifyObservation() throws Exception {
        if(check.has("hosted") && check.get("hosted").getAsBoolean()){
            try{verifyHosted();} catch(Exception e){detail="Selenium DevTools "+e.getClass().getSimpleName(); throw e;}
            return;
        }
        ChromeOptions options=new ChromeOptions();
        options.setExperimentalOption("debuggerAddress","127.0.0.1:"+check.get("port").getAsInt());
        ChromeDriverService service=new ChromeDriverService.Builder()
            .usingDriverExecutable(Path.of(System.getProperty("driver")).toFile()).usingAnyFreePort().build();
        try {
            ChromeDriver browser=new ChromeDriver(service,options);
            String target=check.get("url").getAsString();
            String type=check.get("check").getAsString();
            String expected=check.get("expected").getAsString();
            detail="Checking "+type+" with Java 21 and Selenium";
            new WebDriverWait(browser,Duration.ofSeconds(7)).until(d -> {
                if(!target.equals(d.getCurrentUrl()))throw new IllegalStateException("Page changed");
                return switch(type){
                    case "title" -> d.getTitle().contains(expected);
                    case "text" -> d.findElement(By.tagName("body")).getText().contains(expected);
                    case "load" -> !d.findElement(By.tagName("body")).getText().isBlank();
                    default -> throw new IllegalArgumentException("Unsupported assertion");
                };
            });
            outcome="Passed";
            detail="Selenium verified "+type;
        } catch (org.openqa.selenium.TimeoutException e) {
            outcome="Failed";
            detail="Expected "+check.get("check").getAsString()+" observation missing";
            throw new AssertionError(detail);
        } catch(Exception e){
            detail="Selenium "+e.getClass().getSimpleName()+": "+String.valueOf(e.getMessage()).split("\\n")[0];
            throw e;
        } finally {
            // The controlling process owns the shared Chrome session and captures the final frame.
            service.stop();
        }
    }

    static void report(JsonArray results) throws Exception {
        ExtentReports extent=new ExtentReports();
        ExtentSparkReporter spark=new ExtentSparkReporter("extent.html");
        spark.config().setDocumentTitle("Mission Control · Execution");
        spark.config().setReportName("Observed browser checks");
        extent.attachReporter(spark);
        Files.createDirectories(Path.of("allure-results"));
        for(JsonElement el:results){
            JsonObject row=el.getAsJsonObject();
            String id=row.get("id").getAsString(), status=row.get("status").getAsString();
            String message=row.get("message").getAsString();
            ExtentTest test=extent.createTest(id).assignCategory(row.get("engine").getAsString());
            String safe=message.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;");
            switch(status){
                case "Passed" -> test.pass(safe);
                case "Failed" -> test.fail(safe);
                default -> test.skip(safe);
            }
            String uuid=UUID.randomUUID().toString();
            JsonObject result=new JsonObject();
            result.addProperty("uuid",uuid);
            result.addProperty("historyId",row.get("history").getAsString());
            result.addProperty("name",id);
            result.addProperty("fullName",row.get("engine").getAsString()+"."+id);
            result.addProperty("stage","finished");
            result.addProperty("status",switch(status){case "Passed"->"passed";case "Failed"->"failed";default->"skipped";});
            result.add("start",row.get("start"));
            result.add("stop",row.get("stop"));
            result.add("statusDetails",gson.toJsonTree(Map.of("message",message)));
            result.add("labels",gson.toJsonTree(List.of(Map.of("name","suite","value",row.get("engine").getAsString()))));
            Files.writeString(Path.of("allure-results",uuid+"-result.json"),gson.toJson(result));
        }
        extent.flush();
    }

    public static void main(String[] args) throws Exception {
        JsonElement input=JsonParser.parseString(Files.readString(Path.of("input.json")));
        if(input.isJsonArray()){report(input.getAsJsonArray());return;}
        check=input.getAsJsonObject();
        TestNG suite=new TestNG();
        suite.setUseDefaultListeners(false);
        suite.setVerbose(0);
        suite.setTestClasses(new Class<?>[]{Mission.class});
        suite.run();
        if(suite.hasFailure() && outcome.equals("Passed"))outcome="Blocked";
        Files.writeString(Path.of("result.json"),gson.toJson(Map.of("status",outcome,"message",detail)));
    }
}
