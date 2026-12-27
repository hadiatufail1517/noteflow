import os
import uuid
from selenium import webdriver
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as ec


def test_register_create_and_reload():
    options = webdriver.ChromeOptions()
    options.add_argument("--headless=new")
    options.add_argument("--window-size=1440,1000")
    driver = webdriver.Remote(os.environ["SELENIUM_URL"], options=options)
    wait = WebDriverWait(driver, 25)
    def element(selector):
        return wait.until(ec.element_to_be_clickable(("css selector", selector)))
    try:
        driver.get(os.environ["APP_URL"].rstrip("/") + "/register")
        uid = uuid.uuid4().hex
        element("#name").send_keys("Lab Tester")
        element("#email").send_keys(uid + "@example.com")
        element("#password").send_keys("Lab!" + uid)
        element(".auth-btn").click()
        wait.until(ec.url_contains("/dashboard"))
        wait.until(ec.element_to_be_clickable(("xpath", "//button[contains(.,'New Note')]"))).click()
        title = "Verify " + uid[:8]
        element('[placeholder="Note title..."]').send_keys(title)
        element('[placeholder="Write your note here..."]').send_keys("Saved through Selenium")
        element(".form-actions .btn-primary").click()
        saved = ec.text_to_be_present_in_element(("tag name", "body"), title)
        wait.until(saved)
        driver.refresh()
        wait.until(saved)
        driver.save_screenshot("/artifacts/saved-note.png")
    except Exception:
        driver.save_screenshot("/artifacts/selenium-failure.png")
        raise
    finally:
        driver.quit()
