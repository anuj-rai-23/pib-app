from fastapi import FastAPI, HTTPException
from datetime import datetime

from pib_service import PIBService

app = FastAPI(title="PIB Articles API")
service = PIBService()


@app.get("/")
def root():
    return {"message": "PIB API is running"}


@app.get("/articles")
async def get_articles(date: str):
    """
    Example:
    /articles?date=2026-04-07
    """
    try:
        target_date = datetime.strptime(date, "%Y-%m-%d").date()
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid date format. Use YYYY-MM-DD")

    data = await service.get_articles(target_date)

    return {
        "date": date,
        "count": len(data),
        "articles": data
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", reload=True)