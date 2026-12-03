FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

COPY ["IUShare.API/IUShare.API.csproj", "IUShare.API/"]
RUN dotnet restore "IUShare.API/IUShare.API.csproj"

COPY IUShare.API/ IUShare.API/
WORKDIR "/src/IUShare.API"
RUN dotnet publish "IUShare.API.csproj" -c Release -o /app/publish /p:UseAppHost=false

FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

RUN mkdir -p /app/storage && chown -R $APP_UID:$APP_UID /app/storage
COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://+:5177
ENV Storage__Provider=Local
ENV Storage__LocalRootPath=/app/storage

EXPOSE 5177
USER $APP_UID

ENTRYPOINT ["dotnet", "IUShare.API.dll"]
